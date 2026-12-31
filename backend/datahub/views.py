"""Data Hub endpoints (superadmin): tables, export, import preview → commit.

The uploaded workbook is stashed under protected_media/datahub/imports/<token>.xlsx
between preview and commit (never in public media), and removed after commit.
"""
import io
import uuid

from django.core.files.base import ContentFile
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from accounts.models import SUPERADMIN
from accounts.permissions import HasRole
from core import audit
from core.errors import RuleError
from core.storage import restricted_storage
from core.uploads import validate_upload

from . import engine, registry

IMPORT_DIR = "datahub/imports"
EXPORT_DIR = "datahub/exports"


@api_view(["GET"])
@permission_classes([HasRole(SUPERADMIN)])
def tables(request):
    return Response(registry.catalogue())


@api_view(["GET"])
@permission_classes([HasRole(SUPERADMIN)])
def export(request):
    keys = [k for k in (request.GET.get("tables") or "").split(",") if k]
    blank = request.GET.get("template") in ("1", "true")
    data = engine.export_workbook(keys, include_rows=not blank)
    stamp = timezone.localtime().strftime("%Y%m%d-%H%M")
    name = f"nbte-datahub-{'template' if blank else 'export'}-{stamp}.xlsx"
    restricted_storage().save(f"{EXPORT_DIR}/{uuid.uuid4().hex}.xlsx", ContentFile(data))  # kept for the record
    audit.log("datahub_export", request.user, note=f"exported {', '.join(keys) or 'all tables'}")
    resp = HttpResponse(data, content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = f'attachment; filename="{name}"'
    return resp


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([HasRole(SUPERADMIN)])
def import_preview(request):
    upload = request.FILES.get("file")
    if upload is None:
        raise RuleError("Choose an .xlsx workbook to import.")
    validate_upload(upload, "spreadsheet")
    data = upload.read()
    try:
        report = engine.import_workbook(io.BytesIO(data), dry_run=True)
    except engine.HubError as exc:
        raise RuleError(str(exc)) from None
    token = uuid.uuid4().hex
    restricted_storage().save(f"{IMPORT_DIR}/{token}.xlsx", ContentFile(data))
    return Response({"token": token, **report})


@api_view(["POST"])
@parser_classes([JSONParser])
@permission_classes([HasRole(SUPERADMIN)])
def import_commit(request):
    token = str(request.data.get("token", ""))
    if not token.isalnum():
        raise RuleError("Preview the workbook first.")
    path = f"{IMPORT_DIR}/{token}.xlsx"
    store = restricted_storage()
    if not store.exists(path):
        raise RuleError("This preview has expired or was already imported. Upload the workbook again.")
    with store.open(path, "rb") as fh:
        data = fh.read()
    report = engine.import_workbook(io.BytesIO(data), dry_run=False)
    store.delete(path)
    if report["applied"]:
        summary = ", ".join(f"{k}: +{v['new']} ~{v['changed']}" for k, v in report["sheets"].items())
        audit.log("datahub_import", request.user, note=summary[:255])
    return Response(report)
