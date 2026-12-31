"""Data Hub endpoints (superadmin): catalogue, masked previews, export
(xlsx or one table as csv), import preview → commit with a safety backup, and
job history with re-downloads (eehub-2 Data Hub, slimmed).

Uploaded workbooks wait under protected_media/datahub/imports/<token>.xlsx
between preview and commit (never public media) and are removed after commit.
"""
import io
import uuid

from django.core.files.base import ContentFile
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from accounts.models import SUPERADMIN
from accounts.permissions import HasRole
from core import audit, tabular
from core.errors import RuleError
from core.storage import restricted_storage
from core.uploads import validate_upload

from . import engine, registry
from .models import DataHubJob

IMPORT_DIR = "datahub/imports"
EXPORT_DIR = "datahub/exports"
BACKUP_DIR = "datahub/backups"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
ADMIN = [HasRole(SUPERADMIN)]
MASK = "•••• hidden"


def _stamp():
    return timezone.localtime().strftime("%Y%m%d-%H%M")


def _job_json(j):
    return {"id": j.id, "kind": j.kind, "status": j.status, "tables": j.tables, "summary": j.summary,
            "by": j.user.full_name if j.user_id else "system", "note": j.note,
            "created_at": j.created_at.isoformat(), "finished_at": j.finished_at.isoformat() if j.finished_at else None,
            "file_name": j.file_name, "downloadable": bool(j.file_path) and restricted_storage().exists(j.file_path)}


@api_view(["GET"])
@permission_classes(ADMIN)
def tables(request):
    return Response(registry.catalogue())


@api_view(["GET"])
@permission_classes(ADMIN)
def table_preview(request, key):
    t = registry.TABLES.get(key)
    if t is None:
        raise Http404
    fields = t.fields()
    masked = [f.attname for f in fields if t.sensitive(f.attname)]
    columns = [f.attname for f in fields]
    rows = []
    for obj in t.queryset()[:5]:
        row = {}
        for f in fields:
            v = f.value_from_object(obj)
            if f.attname in masked and v not in (None, ""):
                row[f.attname] = MASK
            else:
                row[f.attname] = "" if v is None else (v.isoformat() if hasattr(v, "isoformat") else
                                                       (v if isinstance(v, (int, float, bool)) else str(v)[:140]))
        rows.append(row)
    return Response({"key": t.key, "title": t.title, "count": t.model._base_manager.count(),
                     "columns": columns, "masked": masked, "rows": rows,
                     "field_types": {f.attname: ("link" if f.is_relation else f.get_internal_type()) for f in fields}})


@api_view(["GET"])
@permission_classes(ADMIN)
def export(request):
    keys = [k for k in (request.GET.get("tables") or "").split(",") if k]
    blank = request.GET.get("template") in ("1", "true")
    as_csv = request.GET.get("as") == "csv"
    if as_csv:
        if len(keys) != 1 or keys[0] not in registry.TABLES:
            raise RuleError("CSV export holds one table — choose exactly one.")
        t = registry.TABLES[keys[0]]
        fields = t.fields()
        rows = ([f.value_from_object(o) if not hasattr(f.value_from_object(o), "isoformat")
                 else f.value_from_object(o).isoformat() for f in fields] for o in t.queryset().iterator())
        data = tabular.to_csv([f.attname for f in fields], rows)
        name, ctype = f"nbte-{t.key}-{_stamp()}.csv", "text/csv; charset=utf-8"
    else:
        data = engine.export_workbook(keys, include_rows=not blank)
        name, ctype = f"nbte-datahub-{'template' if blank else 'export'}-{_stamp()}.xlsx", XLSX
    path = f"{EXPORT_DIR}/{uuid.uuid4().hex}.{name.rsplit('.', 1)[1]}"
    restricted_storage().save(path, ContentFile(data))
    DataHubJob.objects.create(kind=DataHubJob.EXPORT, user=request.user, tables=keys or list(registry.TABLES),
                              file_path=path, file_name=name, finished_at=timezone.now(),
                              summary={"bytes": len(data), "template": blank, "format": "csv" if as_csv else "xlsx"})
    audit.log("datahub_export", request.user, note=f"exported {', '.join(keys) or 'all tables'}")
    resp = HttpResponse(data, content_type=ctype)
    resp["Content-Disposition"] = f'attachment; filename="{name}"'
    resp["Cache-Control"] = "no-store"
    return resp


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
@permission_classes(ADMIN)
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
    totals = _totals(report)
    DataHubJob.objects.create(kind=DataHubJob.IMPORT, status="previewed", user=request.user, token=token,
                              tables=list(report["sheets"].keys()), summary=totals, file_name=upload.name[:120])
    return Response({"token": token, **report, "totals": totals})


def _totals(report):
    out = {"new": 0, "changed": 0, "unchanged": 0, "errors": 0}
    for s in report["sheets"].values():
        for k in out:
            out[k] += s.get(k, 0)
    return out


@api_view(["POST"])
@parser_classes([JSONParser])
@permission_classes(ADMIN)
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

    # Safety backup of everything, before a single row changes.
    snapshot = engine.export_workbook([], include_rows=True)
    bpath = f"{BACKUP_DIR}/{uuid.uuid4().hex}.xlsx"
    store.save(bpath, ContentFile(snapshot))
    backup = DataHubJob.objects.create(kind=DataHubJob.BACKUP, user=request.user, tables=list(registry.TABLES),
                                       file_path=bpath, file_name=f"nbte-safety-backup-{_stamp()}.xlsx",
                                       finished_at=timezone.now(), note="taken automatically before an import",
                                       summary={"bytes": len(snapshot)})

    report = engine.import_workbook(io.BytesIO(data), dry_run=False)
    store.delete(path)
    job = DataHubJob.objects.filter(kind=DataHubJob.IMPORT, token=token).first()
    if job:
        job.status = "succeeded" if report["applied"] else "failed"
        job.summary = _totals(report)
        job.finished_at = timezone.now()
        job.note = f"safety backup #{backup.id}"
        job.save()
    if report["applied"]:
        summary = ", ".join(f"{k}: +{v['new']} ~{v['changed']}" for k, v in report["sheets"].items())
        audit.log("datahub_import", request.user, note=summary[:255])
    return Response({**report, "backup_job_id": backup.id, "job_id": job.id if job else None})


@api_view(["GET"])
@permission_classes(ADMIN)
def jobs(request):
    return Response([_job_json(j) for j in DataHubJob.objects.select_related("user")[:50]])


@api_view(["GET"])
@permission_classes(ADMIN)
def job_download(request, pk):
    job = get_object_or_404(DataHubJob, pk=pk)
    store = restricted_storage()
    if not job.file_path or not store.exists(job.file_path):
        raise RuleError("This file is no longer kept.", status_code=404)
    with store.open(job.file_path, "rb") as fh:
        data = fh.read()
    audit.log("datahub_download", request.user, note=f"downloaded {job.kind} #{job.id}")
    ctype = "text/csv; charset=utf-8" if job.file_name.endswith(".csv") else XLSX
    resp = HttpResponse(data, content_type=ctype)
    resp["Content-Disposition"] = f'attachment; filename="{job.file_name or "datahub.xlsx"}"'
    resp["Cache-Control"] = "no-store"
    return resp
