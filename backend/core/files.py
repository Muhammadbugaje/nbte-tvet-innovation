"""Signed, expiring download links for private files (pattern: NBTE ICT protected_download).

A link is ``/api/v1/files/<token>/`` where the token is a Django-signed
``{"m": "<app.Model>", "id": "<pk>", "f": "<field>"}``. Links are only issued
after the caller's scope was checked, expire after ``FILE_LINK_MAX_AGE``
seconds, and always download (``Content-Disposition: attachment``, ``nosniff``).
"""
import mimetypes

from django.apps import apps
from django.conf import settings
from django.core import signing
from django.http import FileResponse, JsonResponse

SALT = "nbte.files.v1"


def link_for(instance, field="file", filename=None):
    token = signing.dumps({"m": instance._meta.label, "id": str(instance.pk), "f": field,
                           "n": filename or getattr(instance, "name", "")}, salt=SALT, compress=True)
    return f"/api/v1/files/{token}/"


def download(request, token):
    try:
        data = signing.loads(token, salt=SALT, max_age=settings.FILE_LINK_MAX_AGE)
        model = apps.get_model(data["m"])
        obj = model._base_manager.get(pk=data["id"])
        field = getattr(obj, data["f"])
        handle = field.open("rb")
    except signing.SignatureExpired:
        return JsonResponse({"ok": False, "error": "This download link has expired. Open the file again."}, status=403)
    except (signing.BadSignature, LookupError, KeyError, ValueError):
        return JsonResponse({"ok": False, "error": "This download link is not valid."}, status=403)
    except Exception:
        return JsonResponse({"ok": False, "error": "The file is no longer available."}, status=404)
    name = data.get("n") or field.name.rsplit("/", 1)[-1]
    ctype = mimetypes.guess_type(name)[0] or "application/octet-stream"
    resp = FileResponse(handle, as_attachment=True, filename=name, content_type=ctype)
    resp["X-Content-Type-Options"] = "nosniff"
    resp["Cache-Control"] = "private, no-store"
    return resp
