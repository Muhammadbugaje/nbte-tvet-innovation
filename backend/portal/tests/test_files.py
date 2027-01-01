import io
from pathlib import Path

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _uploads_mode():
    """These tests cover upload mode; links-only (the default) is in test_media_links.py."""
    from core import config
    config.set_value("media.external_uploads", True)


def png(name="photo.png"):
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), "orange").save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def pdf(name="Test Report.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4\n% test\n%%EOF", content_type="application/pdf")


def test_photo_upload_stored_under_media_projects_photos(world, auth_as):
    p = world.draft()
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/", {"file": png(), "caption": "Field test"},
                                      format="multipart")
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["has_photo"] is True and body["photo_caption"] == "Field test"
    assert body["photo_url"].startswith("/media/projects/photos/")
    assert body["photo_clearance"] == "pending"
    on_disk = Path(settings.MEDIA_ROOT) / body["photo_url"].removeprefix("/media/")
    assert on_disk.exists()
    assert body["answers"]["q29"]


def test_photo_upload_rejects_non_image(world, auth_as):
    p = world.draft()
    bad = SimpleUploadedFile("evil.php.jpg", b"<?php system($_GET[1]); ?>")
    r = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/photo/", {"file": bad}, format="multipart")
    assert r.status_code == 400


def test_remove_photo(world, auth_as):
    p = world.draft()
    c = auth_as(world.u["inst"])
    c.post(f"/api/v1/projects/{p.id}/photo/", {"file": png()}, format="multipart")
    r = c.delete(f"/api/v1/projects/{p.id}/photo/")
    assert r.status_code == 200 and r.json()["has_photo"] is False and r.json()["photo_clearance"] == "no_photo"


def test_documents_private_with_signed_links(world, auth_as, api):
    p = world.draft()
    c = auth_as(world.u["inst"])
    r = c.post(f"/api/v1/projects/{p.id}/documents/", {"file": pdf()}, format="multipart")
    assert r.status_code == 201, r.content
    doc = r.json()
    assert doc["name"] == "Test Report.pdf"
    stored = list((Path(settings.PROTECTED_MEDIA_ROOT) / "projects/documents").iterdir())
    assert len(stored) == 1 and "Test" not in stored[0].name
    assert not (Path(settings.MEDIA_ROOT) / "projects/documents").exists()

    link = c.get(f"/api/v1/projects/{p.id}/documents/{doc['id']}/link/").json()["url"]
    api.credentials()  # the signed link itself is the credential
    resp = api.get(link)
    assert resp.status_code == 200
    assert b"%PDF" in b"".join(resp.streaming_content)
    assert "attachment" in resp["Content-Disposition"] and resp["X-Content-Type-Options"] == "nosniff"


def test_other_institution_cannot_get_link(world, auth_as):
    p = world.draft()
    doc = auth_as(world.u["inst"]).post(f"/api/v1/projects/{p.id}/documents/", {"file": pdf()},
                                        format="multipart").json()
    r = auth_as(world.u["other_inst"]).get(f"/api/v1/projects/{p.id}/documents/{doc['id']}/link/")
    assert r.status_code == 404


def test_expired_or_forged_link_refused(world, auth_as, api, settings):
    p = world.draft()
    c = auth_as(world.u["inst"])
    doc = c.post(f"/api/v1/projects/{p.id}/documents/", {"file": pdf()}, format="multipart").json()
    link = c.get(f"/api/v1/projects/{p.id}/documents/{doc['id']}/link/").json()["url"]
    api.credentials()
    assert api.get(link[:-3] + "xyz/").status_code == 403
    settings.FILE_LINK_MAX_AGE = -1
    assert api.get(link).status_code == 403


def test_document_limit_and_delete(world, auth_as):
    p = world.draft()
    c = auth_as(world.u["inst"])
    ids = [c.post(f"/api/v1/projects/{p.id}/documents/", {"file": pdf(f"d{i}.pdf")}, format="multipart").json()
           for i in range(3)]
    r = c.post(f"/api/v1/projects/{p.id}/documents/", {"file": pdf("d4.pdf")}, format="multipart")
    assert r.status_code == 400 and "3" in r.json()["error"]
    assert c.delete(f"/api/v1/projects/{p.id}/documents/{ids[0]['id']}/").status_code == 204
    assert len(list((Path(settings.PROTECTED_MEDIA_ROOT) / "projects/documents").iterdir())) == 2
