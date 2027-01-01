"""Media by link: institutions and industry partners host their own photos and
documents (Google Drive, Cloudinary, …) and share a link. Only NBTE (superadmin)
uploads straight into our media storage — unless the setting
``media.external_uploads`` is switched on."""
import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from core import config

pytestmark = pytest.mark.django_db

CLOUDINARY = "https://res.cloudinary.com/demo/image/upload/v1/poly/solar-dryer.jpg"


def png():
    buf = io.BytesIO()
    Image.new("RGB", (32, 24), "teal").save(buf, "PNG")
    return SimpleUploadedFile("p.png", buf.getvalue(), content_type="image/png")


def test_links_only_is_the_default_and_blocks_institution_file_uploads(world, auth_as):
    p = world.draft()
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/", {"file": png()}, format="multipart")
    assert r.status_code == 403
    assert r.json()["code"] == "links_only"
    assert "link" in r.json()["error"].lower()


def test_superadmin_can_still_upload_in_links_only_mode(world, auth_as):
    p = world.draft()
    r = auth_as(world.u["admin"]).post(f"/api/v1/projects/{p.id}/photo/", {"file": png()}, format="multipart")
    assert r.status_code == 200, r.content
    assert r.json()["photo_url"].startswith("/media/")


def test_institution_sets_photo_by_link(world, auth_as):
    p = world.draft()
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/",
                                      {"url": CLOUDINARY, "caption": "Dryer at work"}, format="json")
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["has_photo"] is True and body["photo_url"] == CLOUDINARY
    assert body["photo_caption"] == "Dryer at work" and body["photo_clearance"] == "pending"


def test_google_drive_share_links_become_direct_image_links(world, auth_as):
    p = world.draft()
    share = "https://drive.google.com/file/d/1AbC_dEf-123/view?usp=sharing"
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/", {"url": share}, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["photo_url"] == "https://drive.google.com/thumbnail?id=1AbC_dEf-123&sz=w1600"


@pytest.mark.parametrize("bad", [
    "http://example.com/a.jpg",             # not https
    "javascript:alert(1)",
    "https://localhost/a.jpg",
    "https://127.0.0.1/a.jpg",
    "https://10.0.0.5/a.jpg",
    "https://user:pw@example.com/a.jpg",    # credentials in the link
    "https://" + "a" * 600 + ".com/x.jpg",  # too long
    "",
])
def test_unsafe_links_are_refused(world, auth_as, bad):
    p = world.draft()
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/", {"url": bad}, format="json")
    assert r.status_code == 400, (bad, r.content)


def test_documents_by_link(world, auth_as):
    p = world.draft()
    c = auth_as(world.u["inst"])
    r = c.post(f"/api/v1/projects/{p.id}/documents/",
               {"url": "https://drive.google.com/file/d/9Zz/view", "name": "Test report.pdf"}, format="json")
    assert r.status_code == 201, r.content
    doc = r.json()
    assert doc["has_file"] is False and doc["is_link"] is True
    link = c.get(f"/api/v1/projects/{p.id}/documents/{doc['id']}/link/").json()
    assert link["url"] == "https://drive.google.com/file/d/9Zz/view"
    # file uploads stay blocked for the institution
    f = SimpleUploadedFile("r.pdf", b"%PDF-1.4\n%%EOF", content_type="application/pdf")
    assert c.post(f"/api/v1/projects/{p.id}/documents/", {"file": f}, format="multipart").status_code == 403


def test_turning_uploads_on_lets_institutions_upload_again(world, auth_as):
    config.set_value("media.external_uploads", True)
    p = world.draft()
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/", {"file": png()}, format="multipart")
    assert r.status_code == 200, r.content


def test_new_project_can_carry_a_photo_link(world, auth_as):
    c = auth_as(world.u["inst"])
    p = world.draft()
    r = c.patch(f"/api/v1/projects/{p.id}/", {"photo_url": CLOUDINARY, "has_photo": True}, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["photo_url"] == CLOUDINARY


def test_bootstrap_tells_the_screen_which_mode_applies(world, auth_as):
    inst = auth_as(world.u["inst"]).get("/api/v1/bootstrap/").json()["settings"]
    admin = auth_as(world.u["admin"]).get("/api/v1/bootstrap/").json()["settings"]
    assert inst["mediaLinksOnly"] is True
    assert admin["mediaLinksOnly"] is False
