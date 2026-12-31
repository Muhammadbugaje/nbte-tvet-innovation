"""Upload allow-list (ported from NBTE ICT ``core/uploads.py``, tightened).

``validate_upload(file, kind)`` runs before any file reaches storage:

* extension must be on the allow-list for the kind (``image`` / ``document``);
* size must be within ``settings.UPLOAD_MAX_BYTES``;
* the content must match the extension (magic bytes / Pillow verification),
  so ``evil.php.jpg`` or a renamed executable is rejected;
* images are fully decoded by Pillow (``reencode_image`` strips metadata).
"""
import io
import os
import zipfile

from django.conf import settings
from django.core.exceptions import ValidationError

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
DOCUMENT_EXTENSIONS = {"pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "webp"}
SPREADSHEET_EXTENSIONS = {"xlsx"}
TABULAR_EXTENSIONS = {"xlsx", "csv"}
ALLOWED = {"image": IMAGE_EXTENSIONS, "document": DOCUMENT_EXTENSIONS, "spreadsheet": SPREADSHEET_EXTENSIONS,
           "tabular": TABULAR_EXTENSIONS}

_OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"  # legacy .doc / .xls


def extension_of(name):
    return os.path.splitext(name or "")[1].lower().lstrip(".")


def _head(f, n=8):
    pos = f.tell() if hasattr(f, "tell") else 0
    f.seek(0)
    data = f.read(n)
    f.seek(pos)
    return data


def _is_image(f):
    from PIL import Image
    try:
        f.seek(0)
        with Image.open(f) as img:
            img.verify()
        return True
    except Exception:
        return False
    finally:
        f.seek(0)


def _is_zip(f):
    try:
        f.seek(0)
        return zipfile.is_zipfile(f)
    finally:
        f.seek(0)


def _is_text(f):
    """CSV must be UTF-8 text: no NUL bytes, no executable/zip headers."""
    head = _head(f, 64 * 1024)
    if b"\x00" in head or head[:2] in (b"MZ", b"PK") or head[:4] == b"\x7fELF":
        return False
    try:
        head.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        # a multi-byte char cut at the 64 KB boundary is fine
        return exc.start >= len(head) - 4
    return True


def validate_upload(f, kind="document"):
    allowed = ALLOWED.get(kind, DOCUMENT_EXTENSIONS)
    ext = extension_of(getattr(f, "name", ""))
    if ext not in allowed:
        raise ValidationError(f"“.{ext or '?'}” files are not allowed here. Allowed: {', '.join(sorted(allowed))}.")
    size = getattr(f, "size", None) or 0
    limit = settings.UPLOAD_MAX_BYTES
    if size > limit:
        raise ValidationError(f"The file is too large ({size // 1024} KB). The limit is {limit // (1024 * 1024)} MB.")
    if size == 0:
        raise ValidationError("The file is empty.")

    if ext in IMAGE_EXTENSIONS:
        ok = _is_image(f)
    elif ext == "pdf":
        ok = _head(f, 5) == b"%PDF-"
    elif ext in ("docx", "xlsx"):
        ok = _is_zip(f)
    elif ext in ("doc", "xls"):
        ok = _head(f, 8) == _OLE_MAGIC
    elif ext == "csv":
        ok = _is_text(f)
    else:
        ok = False
    if not ok:
        raise ValidationError("The file's contents do not match its type.")


def reencode_image(f, max_side=2400):
    """Decode and re-save the image: strips EXIF/GPS and any appended payload."""
    from django.core.files.base import ContentFile
    from PIL import Image, ImageOps

    f.seek(0)
    with Image.open(f) as img:
        img = ImageOps.exif_transpose(img)
        if max(img.size) > max_side:
            img.thumbnail((max_side, max_side))
        fmt = "PNG" if img.mode in ("RGBA", "LA", "P") else "JPEG"
        if fmt == "JPEG" and img.mode != "RGB":
            img = img.convert("RGB")
        out = io.BytesIO()
        img.save(out, fmt, quality=86, optimize=True)
    base = os.path.splitext(os.path.basename(getattr(f, "name", "photo")))[0] or "photo"
    return ContentFile(out.getvalue(), name=f"{base}.{'png' if fmt == 'PNG' else 'jpg'}")
