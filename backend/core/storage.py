"""File-storage discipline (ported from NBTE ICT ``core/storage.py``).

* Every FileField/ImageField uses ``uuid_upload_to`` -> ``<MEDIA_SUBDIR>/<uuid4hex><ext>``.
  The user-supplied name is NEVER part of the on-disk path; the original
  name is kept in a DB column (``capture_original_filename``).
* ``MEDIA_SUBDIR`` on the model IS the folder under the media root
  (``projects/photos``, ``projects/documents`` …). Models without one land
  in ``<app_label>/uploads`` so nothing is ever loose in the root.
* Public files live under ``MEDIA_ROOT`` (served at /media/). Private files
  use ``RestrictedMediaStorage`` rooted at ``PROTECTED_MEDIA_ROOT`` — outside
  MEDIA_ROOT, with no URL; they stream only through signed download links.
* Moving to Supabase Storage / R2 / Cloudinary later = change
  ``settings.STORAGES`` only (docs/MEDIA_STORAGE.md).
"""
import os
import re
import uuid

from django.conf import settings
from django.core.files.storage import FileSystemStorage

_SAFE_EXT = re.compile(r"^\.[a-z0-9]{1,10}$")


class PublicMediaStorage(FileSystemStorage):
    """MEDIA_ROOT / MEDIA_URL, resolved from settings at use time."""


class RestrictedMediaStorage(FileSystemStorage):
    """Rooted at PROTECTED_MEDIA_ROOT; deliberately has no public URL."""

    @property
    def base_location(self):
        return str(settings.PROTECTED_MEDIA_ROOT)

    @property
    def location(self):
        return os.path.abspath(self.base_location)

    @property
    def base_url(self):
        return None

    def url(self, name):
        raise ValueError("Restricted files have no public URL; use a signed download link.")


def restricted_storage():
    """Callable for FileField(storage=...) so migrations never embed a path."""
    from django.core.files.storage import storages
    return storages["restricted"]


def _subdir(instance):
    declared = (getattr(instance, "MEDIA_SUBDIR", None) or "").strip("/")
    return declared or f"{instance._meta.app_label}/uploads"


def uuid_upload_to(instance, filename):
    ext = os.path.splitext(filename or "")[1].lower()
    if not _SAFE_EXT.match(ext):
        ext = ""
    return f"{_subdir(instance)}/{uuid.uuid4().hex}{ext}"


def capture_original_filename(instance, field_name, target_attr):
    """Call from save() before super().save(): keep the human-readable name."""
    field_file = getattr(instance, field_name, None)
    if field_file and not getattr(field_file, "_committed", True):
        name = os.path.basename(getattr(field_file.file, "name", "") or "")
        setattr(instance, target_attr, name[:255])
