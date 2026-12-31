import pytest

from portal import services as s
from portal.tests.conftest import REVIEW_OK

pytestmark = pytest.mark.django_db
STATE_KEYS = {"institutions", "projects", "users", "reviews", "enquiries", "notifications", "activity",
              "requestTypes", "categories", "rules", "permissions", "settings", "version"}


def published(w):
    p = w.draft()
    s.submit_project(w.u["inst"], p)
    s.assign_reviewer(w.u["desk"], p, w.u["reviewer"], "2027-01-15")
    s.submit_review(w.u["reviewer"], p, REVIEW_OK)
    s.publish_project(w.u["ict"], p)
    p.refresh_from_db()
    return p


def test_bootstrap_shape_for_staff(world, auth_as):
    published(world)
    r = auth_as(world.u["admin"]).get("/api/v1/bootstrap/")
    assert r.status_code == 200
    data = r.json()
    assert STATE_KEYS <= set(data)
    proj = data["projects"][0]
    for key in ("id", "project_ref", "institution_id", "status", "summary_clearance", "photo_url", "documents",
                "answers", "summary_version", "approved_snapshot"):
        assert key in proj
    review = data["reviews"][0]
    assert review["reviewer"] == "Dr Fatima Bello" and review["reviewer_id"]


def test_institution_scope_isolated(world, auth_as):
    mine = world.draft(title="Mine")
    theirs = world.draft(title="Theirs", institution=world.other, institution_name=world.other.name,
                         created_by=world.u["other_inst"])
    data = auth_as(world.u["inst"]).get("/api/v1/bootstrap/").json()
    ids = {p["id"] for p in data["projects"]}
    assert mine.id in ids and theirs.id not in ids
    c = auth_as(world.u["inst"])
    assert c.get(f"/api/v1/projects/{theirs.id}/").status_code == 404
    assert c.patch(f"/api/v1/projects/{theirs.id}/", {"title": "x"}, format="json").status_code == 404
    assert c.post(f"/api/v1/projects/{theirs.id}/submit/").status_code == 404
    # users list never exposes other institutions' accounts or passwords
    emails = {u["email"] for u in data["users"]}
    assert "inst@kdp.edu.ng" not in emails
    assert all("password" not in u for u in data["users"])


def test_staff_do_not_see_drafts_but_admin_does(world, auth_as):
    d = world.draft()
    assert d.id not in {p["id"] for p in auth_as(world.u["desk"]).get("/api/v1/bootstrap/").json()["projects"]}
    assert d.id in {p["id"] for p in auth_as(world.u["admin"]).get("/api/v1/bootstrap/").json()["projects"]}


def test_anonymous_sees_only_public_projection(world, api):
    p = published(world)
    world.draft(title="Secret draft")
    r = api.get("/api/v1/public/projects/")
    assert r.status_code == 200
    items = r.json()["results"]
    assert [i["title"] for i in items] == [p.title]
    assert sorted(items[0]) == ["category", "id", "institution", "photo", "published_at", "slug", "summary", "title"]
    assert api.get(f"/api/v1/public/projects/{p.public_slug}/").status_code == 200
    boot = api.get("/api/v1/bootstrap/").json()
    assert [x["id"] for x in boot["projects"]] == [p.id]
    assert boot["projects"][0]["project_ref"] == "" and boot["projects"][0]["answers"] == {}
    assert boot["users"] == [] and boot["enquiries"] == [] and boot["reviews"] == []


def test_reviewer_cannot_publish(world, auth_as):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    s.assign_reviewer(world.u["desk"], p, world.u["reviewer"], "2027-01-15")
    s.submit_review(world.u["reviewer"], p, REVIEW_OK)
    r = auth_as(world.u["reviewer"]).post(f"/api/v1/projects/{p.id}/publish/")
    assert r.status_code == 403
    r = auth_as(world.u["ict"]).post(f"/api/v1/projects/{p.id}/publish/")
    assert r.status_code == 200, r.content
    assert r.json()["status"] == "published"


def test_actions_over_http(world, auth_as):
    c = auth_as(world.u["inst"])
    from portal.tests.conftest import complete_answers
    r = c.post("/api/v1/projects/", {"title": "New Kiln", "category": "Innovation or prototype",
                                     "answers": complete_answers(), "declarations": [True, True, True],
                                     "summary": "A cleared public summary of the project.", "restrictions": "None"},
               format="json")
    assert r.status_code == 201, r.content
    pid = r.json()["id"]
    r = c.post(f"/api/v1/projects/{pid}/submit/")
    assert r.status_code == 200, r.content
    r = auth_as(world.u["desk"]).post(f"/api/v1/projects/{pid}/assign/",
                                      {"reviewer_id": world.u["reviewer"].id, "due_at": "2027-02-01"}, format="json")
    assert r.status_code == 200, r.content
    r = auth_as(world.u["reviewer"]).post(f"/api/v1/projects/{pid}/review/", REVIEW_OK, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["status"] == "approved"


def test_rule_error_shape(world, auth_as):
    p = world.draft(answers={})
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/submit/")
    assert r.status_code == 400
    body = r.json()
    assert body["ok"] is False and "required" in body["error"] and body["field_errors"]


def test_public_enquiry_rate_limited_and_honeypot(world, api):
    p = published(world)
    payload = {"project_id": p.id, "partnerName": "Ada", "organisation": "AgroVet", "email": "ada@agrovet.ng",
               "reason": "Partnership", "consent": True, "message": "We would like to discuss a pilot deployment."}
    r = api.post("/api/v1/public/enquiries/", payload, format="json")
    assert r.status_code == 201 and r.json()["reference"].startswith("ENQ-")
    assert api.post("/api/v1/public/enquiries/", {**payload, "honeypot": "x"}, format="json").status_code == 400
    for _ in range(5):
        api.post("/api/v1/public/enquiries/", payload, format="json")
    assert api.post("/api/v1/public/enquiries/", payload, format="json").status_code == 429


def test_notifications_read(world, auth_as):
    published(world)
    c = auth_as(world.u["inst"])
    notes = c.get("/api/v1/bootstrap/").json()["notifications"]
    assert notes and all(n["audience"] in ("all", "institution_desk_officer") for n in notes)
    nid = notes[0]["id"]
    assert c.post(f"/api/v1/notifications/{nid}/read/").status_code == 200
    again = {n["id"]: n for n in c.get("/api/v1/bootstrap/").json()["notifications"]}
    assert world.u["inst"].id in again[nid]["read_by"]
    assert c.post("/api/v1/notifications/read-all/").status_code == 200


def test_admin_crud_categories_and_settings(world, auth_as):
    admin = auth_as(world.u["admin"])
    r = admin.post("/api/v1/categories/", {"code": "AGR", "name": "Agriculture", "description": "", "tone": "green",
                                           "active": True}, format="json")
    assert r.status_code == 201, r.content
    r = admin.patch("/api/v1/settings/", {"submissionOpen": False}, format="json")
    assert r.status_code == 200 and r.json()["submissionOpen"] is False
    assert auth_as(world.u["inst"]).patch("/api/v1/settings/", {"submissionOpen": True}, format="json").status_code == 403
    admin = auth_as(world.u["admin"])
    r = admin.put("/api/v1/permissions/ir_officer/enquiries/", {"actions": ["view", "edit"]}, format="json")
    assert r.status_code == 200


def test_create_accepts_client_id_but_not_duplicates_or_junk(world, auth_as):
    c = auth_as(world.u["inst"])
    body = {"id": "0b9c7a52-5a8e-4a9b-9a4e-0f7e9f3b2c11", "title": "Client id", "answers": {}}
    r = c.post("/api/v1/projects/", body, format="json")
    assert r.status_code == 201 and r.json()["id"] == body["id"]
    assert c.post("/api/v1/projects/", body, format="json").json()["id"] != body["id"]
    junk = c.post("/api/v1/projects/", {**body, "id": "../etc"}, format="json").json()["id"]
    assert junk != "../etc"


def test_enquiry_accepts_client_id(world, api):
    p = published(world)
    payload = {"id": "4f1a2b3c-aaaa-bbbb-cccc-1234567890ab", "project_id": p.id, "partnerName": "Ada",
               "organisation": "AgroVet", "email": "ada@agrovet.ng", "reason": "Partnership", "consent": True,
               "message": "We would like to discuss a pilot deployment."}
    assert api.post("/api/v1/public/enquiries/", payload, format="json").json()["id"] == payload["id"]


def test_admin_user_create_with_client_id(world, auth_as):
    r = auth_as(world.u["admin"]).post("/api/v1/users/", {"id": "7e0d3a7c-1111-2222-3333-444455556666",
                                                          "email": "new@nbte.gov.ng", "full_name": "New Officer",
                                                          "role": "ir_officer", "status": "active",
                                                          "password": "Str0ngPass!"}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["id"] == "7e0d3a7c-1111-2222-3333-444455556666"
