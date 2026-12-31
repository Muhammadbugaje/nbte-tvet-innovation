import io

import pytest
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from core.storage import uuid_upload_to
from core.uploads import validate_upload


def _png_bytes(size=(20, 20)):
    buf = io.BytesIO()
    Image.new("RGB", size, "green").save(buf, "PNG")
    return buf.getvalue()


def test_healthz(client):
    r = client.get("/healthz")
    assert r.status_code == 200
    assert r.json()["ok"] is True


class _Photo:
    MEDIA_SUBDIR = "projects/photos"

    class _meta:
        app_label = "portal"


def test_upload_path_is_uuid_under_subdir():
    path = uuid_upload_to(_Photo(), "My Holiday Photo.JPG")
    folder, name = path.rsplit("/", 1)
    assert folder == "projects/photos"
    assert name.endswith(".jpg") and len(name) == 32 + 4
    assert "Holiday" not in path


def test_upload_path_drops_unsafe_extension():
    path = uuid_upload_to(_Photo(), "x.<script>")
    assert path.rsplit("/", 1)[1].count(".") == 0


def test_upload_accepts_real_png():
    f = SimpleUploadedFile("pic.png", _png_bytes(), content_type="image/png")
    validate_upload(f, "image")


@pytest.mark.parametrize("name,data,kind", [
    ("evil.php", b"<?php ?>", "document"),
    ("evil.php.jpg", b"<?php echo 1; ?>", "image"),       # disguised: not an image
    ("report.pdf", b"not a pdf at all", "document"),       # wrong magic bytes
    ("photo.pdf", b"%PDF-1.4", "image"),                   # documents are not photos
])
def test_upload_rejects_disguised_and_oversized(name, data, kind):
    with pytest.raises(ValidationError):
        validate_upload(SimpleUploadedFile(name, data), kind)


def test_upload_rejects_oversized(settings):
    settings.UPLOAD_MAX_BYTES = 100
    f = SimpleUploadedFile("big.pdf", b"%PDF-1.4" + b"0" * 200)
    with pytest.raises(ValidationError):
        validate_upload(f, "document")
