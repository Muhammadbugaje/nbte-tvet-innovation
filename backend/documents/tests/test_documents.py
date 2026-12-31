import pytest

from documents.codes import new_short_code, normalise_short_code
from documents.models import IssuedDocument
from documents.render import render
from portal import services as s
from portal.tests.conftest import REVIEW_OK

pytestmark = pytest.mark.django_db


def _published(w):
    p = w.draft()
    s.submit_project(w.u["inst"], p)
    s.assign_reviewer(w.u["desk"], p, w.u["reviewer"], "2027-01-15")
    s.submit_review(w.u["reviewer"], p, REVIEW_OK)
    s.publish_project(w.u["ict"], p)
    p.refresh_from_db()
    return p


def test_render_returns_pdf_with_watermark_text():
    pdf = render({"reference": "NBTE/X/1", "date": "31 Dec 2026", "subject": "Test", "paragraphs": ["Hello"],
                  "facts": [("A", "B")], "provisional": True, "watermark": {"text": "PROVISIONAL"},
                  "qr_url": "https://example.ng/verify/abc", "short_code": "NBTE-ABCD-EFGH"})
    assert pdf.startswith(b"%PDF")
    assert len(pdf) > 3000


def test_short_codes():
    code = new_short_code()
    assert code.startswith("NBTE-") and len(code) == 14
    assert normalise_short_code(code.lower().replace("-", " ")) == code
    assert normalise_short_code("hello") == ""


def test_publish_issues_certificate_automatically(world):
    p = _published(world)
    doc = IssuedDocument.objects.get(kind="publication_certificate", subject_id=p.id)
    assert doc.status == "valid" and doc.file.name.startswith("documents/issued/")
    with doc.file.open("rb") as fh:
        assert fh.read(4) == b"%PDF"


def test_dossier_issue_download_and_scope(world, auth_as):
    p = world.draft()
    c = auth_as(world.u["inst"])
    r = c.post("/api/v1/documents/issue/", {"kind": "project_dossier", "subject_id": p.id}, format="json")
    assert r.status_code == 201, r.content
    doc = r.json()
    assert doc["watermark"] == "DRAFT — NOT SUBMITTED"
    resp = c.get(f"/api/v1/documents/{doc['id']}/download/")
    assert resp.status_code == 200 and b"".join(resp.streaming_content).startswith(b"%PDF")
    assert auth_as(world.u["other_inst"]).get(f"/api/v1/documents/{doc['id']}/download/").status_code == 404
    assert auth_as(world.u["other_inst"]).post("/api/v1/documents/issue/",
                                               {"kind": "project_dossier", "subject_id": p.id},
                                               format="json").status_code == 404


def test_reissue_supersedes(world, auth_as):
    p = world.draft()
    c = auth_as(world.u["inst"])
    first = c.post("/api/v1/documents/issue/", {"kind": "project_dossier", "subject_id": p.id}, format="json").json()
    c.post("/api/v1/documents/issue/", {"kind": "project_dossier", "subject_id": p.id}, format="json")
    assert IssuedDocument.objects.get(pk=first["id"]).status == "superseded"


def test_verify_valid_revoked_and_unknown(world, auth_as, api):
    p = _published(world)
    doc = IssuedDocument.objects.get(kind="publication_certificate", subject_id=p.id)
    r = api.get(f"/api/v1/verify/{doc.short_code}/")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "valid" and body["title"] == p.title
    assert "email" not in str(body).lower()
    assert api.get(f"/api/v1/verify/{doc.token}/").json()["status"] == "valid"
    auth_as(world.u["admin"]).post(f"/api/v1/documents/{doc.id}/revoke/", {"reason": "Issued in error"}, format="json")
    api.credentials()
    assert api.get(f"/api/v1/verify/{doc.short_code}/").json()["status"] == "revoked"
    assert api.get("/api/v1/verify/NBTE-ZZZZ-ZZZZ/").json()["status"] == "not_found"
    doc.refresh_from_db()
    assert doc.verify_count == 3


def test_route_issues_referral_letter(world):
    p = _published(world)
    e = s.add_enquiry(None, {"project_id": p.id, "partnerName": "Ada", "organisation": "AgroVet",
                             "email": "ada@agrovet.ng", "reason": "Partnership", "consent": True,
                             "message": "We would like to discuss a pilot deployment."})
    s.route_enquiry(world.u["ir"], e, world.inst.id, "2027-01-20")
    assert IssuedDocument.objects.filter(kind="enquiry_referral_letter", subject_id=e.id).exists()


def test_partner_cannot_list_or_download_referral_letters(world, auth_as):
    p = _published(world)
    e = s.add_enquiry(world.u["partner"], {"project_id": p.id, "partnerName": "Ada", "organisation": "AgroVet",
                                          "email": world.u["partner"].email, "reason": "Partnership", "consent": True,
                                          "message": "We would like to discuss a pilot deployment."})
    s.route_enquiry(world.u["ir"], e, world.inst.id, "2027-01-20")
    letter = IssuedDocument.objects.get(kind="enquiry_referral_letter", subject_id=e.id)
    c = auth_as(world.u["partner"])
    assert c.get("/api/v1/documents/").json() == []
    assert c.get(f"/api/v1/documents/{letter.id}/download/").status_code == 404
    # the institution it was routed to can still open it
    assert auth_as(world.u["inst"]).get(f"/api/v1/documents/{letter.id}/download/").status_code == 200
