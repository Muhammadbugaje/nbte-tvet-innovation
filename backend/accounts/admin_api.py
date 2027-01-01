"""User administration API (superadmin) — eehub-2 / NBTE ICT standard.

    GET  users/stats/                     counts for the header tiles
    POST users/bulk/                      activate | deactivate | delete | sign_out (≤ 500 ids)
    POST users/<id>/reset-password/       generate (shown once) | set; forces a change at next sign-in
    GET  users/<id>/sessions/             signed-in devices
    POST users/<id>/sign-out/             revoke every device
    GET  users/<id>/activity/             audit rows by or about the person
    GET  users/export/?as=csv|xlsx     filtered export, formula-safe
    GET  users/import/template/           xlsx template with notes
    POST users/import/preview/            csv/xlsx → per-row create/update/error (nothing saved)
    POST users/import/commit/             apply a preview once (token, optional skip_errors)

Protection (eehub-2 rank rule): nobody changes another superadmin through these
actions, nobody acts on themselves in bulk, and the last active superadmin stays.
"""
import datetime as dt
import re
import secrets
import uuid

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from core import audit, tabular
from core.errors import RuleError
from core.storage import restricted_storage
from core.uploads import extension_of, validate_upload

from django.contrib.auth.hashers import make_password

from . import center
from .hashers import TEMP_HASHER
from .models import ROLES, SUPERADMIN, User, UserSession
from .permissions import HasRole

ADMIN = [HasRole(SUPERADMIN)]
BULK_ACTIONS = ("activate", "deactivate", "delete", "sign_out")
BULK_CAP = 500
IMPORT_DIR = "users/imports"
IMPORT_MAX_ROWS = 2000
IMPORT_MAX_BYTES = 10 * 1024 * 1024
EXPORT_COLUMNS = ["id", "email", "full_name", "role", "status", "institution_id", "institution",
                  "organisation", "phone", "last_login", "created_at"]
IMPORT_COLUMNS = ["email", "full_name", "role", "institution_id", "status", "organisation", "phone"]
IMPORT_NOTES = {
    "email": "REQUIRED. Matches an existing account (updated) or creates a new one.",
    "full_name": "REQUIRED.",
    "role": "REQUIRED. One of: " + ", ".join(r for r in ROLES if r != SUPERADMIN),
    "institution_id": "Required for institution desk officers. See the Institutions sheet of a Data Hub export.",
    "status": "active (default) or inactive.",
}
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def temp_password():
    """XXXX-XXXX-XXXX from an alphabet without look-alikes (0/O, 1/l/I)."""
    return "-".join("".join(secrets.choice(_ALPHABET) for _ in range(4)) for _ in range(3))


def _protected_reason(actor, target):
    if target.pk == actor.pk:
        return "You cannot do this to yourself."
    if target.role == SUPERADMIN:
        return "Protected: superadmin accounts can only be changed by their owner."
    return ""


def _filtered(request):
    qs = User.objects.select_related("institution").order_by("full_name")
    g = request.GET
    for term in str(g.get("q", "")).split()[:5]:
        qs = qs.filter(Q(full_name__icontains=term) | Q(email__icontains=term) | Q(organisation__icontains=term)
                       | Q(institution__name__icontains=term))
    if g.get("role") in ROLES:
        qs = qs.filter(role=g["role"])
    if g.get("status") in ("active", "inactive"):
        qs = qs.filter(status=g["status"])
    if g.get("institution"):
        qs = qs.filter(institution_id=g["institution"])
    if g.get("ids"):
        qs = qs.filter(pk__in=[i for i in g["ids"].split(",") if i][:BULK_CAP])
    return qs


# ---------------------------------------------------------------- stats & bulk

@api_view(["GET"])
@permission_classes(ADMIN)
def stats(request):
    total = User.objects.count()
    active = User.objects.filter(status="active").count()
    by_role = {r: 0 for r in ROLES}
    by_role.update({row["role"]: row["n"] for row in User.objects.values("role").annotate(n=Count("pk"))})
    since = timezone.now() - dt.timedelta(days=30)
    return Response({
        "total": total, "active": active, "inactive": total - active, "by_role": by_role,
        "never_signed_in": User.objects.filter(last_login__isnull=True).count(),
        "new_30d": User.objects.filter(created_at__gte=since).count(),
        "signed_in_7d": User.objects.filter(last_login__gte=timezone.now() - dt.timedelta(days=7)).count(),
        "must_change_password": User.objects.filter(must_change_password=True).count(),
    })


@api_view(["POST"])
@permission_classes(ADMIN)
def bulk(request):
    action = request.data.get("action")
    ids = request.data.get("ids") or []
    if action not in BULK_ACTIONS:
        raise RuleError("Unknown action.")
    if not isinstance(ids, list) or not ids:
        raise RuleError("Choose at least one person.")
    if len(ids) > BULK_CAP:
        raise RuleError(f"At most {BULK_CAP} people at a time.")
    found = {u.pk: u for u in User.objects.filter(pk__in=[str(i) for i in ids])}
    done, skipped = 0, []
    with transaction.atomic():
        for raw in ids:
            uid = str(raw)
            user = found.get(uid)
            if user is None:
                skipped.append({"id": uid, "reason": "Not found."})
                continue
            reason = _protected_reason(request.user, user)
            if reason:
                skipped.append({"id": uid, "reason": reason})
                continue
            if action in ("activate", "deactivate"):
                status = "active" if action == "activate" else "inactive"
                if user.status != status:
                    user.status = status
                    user.save(update_fields=["status", "updated_at"])
                if status == "inactive":
                    center.revoke_all(user)
            elif action == "sign_out":
                center.revoke_all(user)
            elif action == "delete":
                user.delete()
            done += 1
    audit.log("user_bulk", None, model_label="accounts.User", object_pk="bulk",
              object_repr=f"{action} × {done}", note=f"bulk {action}: {done} done, {len(skipped)} skipped")
    return Response({"ok": True, "action": action, "done": done, "skipped": skipped,
                     "message": f"{done} {'person' if done == 1 else 'people'} updated."
                                + (f" {len(skipped)} skipped." if skipped else "")})


# ---------------------------------------------------------------- one person

@api_view(["POST"])
@permission_classes(ADMIN)
def reset_password(request, pk):
    user = get_object_or_404(User, pk=pk)
    reason = _protected_reason(request.user, user)
    if reason:
        raise RuleError(reason, status_code=403)
    mode = request.data.get("mode", "generate")
    body = {"ok": True}
    if mode == "set":
        password = str(request.data.get("password", ""))
        try:
            from django.contrib.auth import password_validation
            password_validation.validate_password(password, user)
        except ValidationError as exc:
            raise RuleError(" ".join(exc.messages), {"password": " ".join(exc.messages)}) from None
    else:
        password = temp_password()
        body["temporary_password"] = password  # shown once, never stored in clear
    user.set_password(password)
    user.must_change_password = True
    user.save(update_fields=["password", "must_change_password", "updated_at"])
    revoked = center.revoke_all(user)
    audit.log("password_reset_by_admin", user, note=f"password {'generated' if mode != 'set' else 'set'} by an administrator; {revoked} device(s) signed out")
    body["signed_out"] = revoked
    return Response(body)


@api_view(["GET"])
@permission_classes(ADMIN)
def user_sessions(request, pk):
    user = get_object_or_404(User, pk=pk)
    rows = UserSession.objects.filter(user=user, revoked_at__isnull=True).order_by("-last_seen_at")[:50]
    return Response([center.session_json(r) for r in rows])


@api_view(["POST"])
@permission_classes(ADMIN)
def sign_out(request, pk):
    user = get_object_or_404(User, pk=pk)
    if user.pk == request.user.pk:
        raise RuleError("Use My account → Devices to sign yourself out elsewhere.")
    revoked = center.revoke_all(user)
    audit.log("sessions_revoked_by_admin", user, note=f"{revoked} device(s) signed out by an administrator")
    return Response({"ok": True, "revoked": revoked})


@api_view(["GET"])
@permission_classes(ADMIN)
def activity(request, pk):
    from core.models import AuditLogEntry
    user = get_object_or_404(User, pk=pk)
    rows = (AuditLogEntry.objects
            .filter(Q(actor=user) | Q(model_label="accounts.User", object_pk=user.pk) | Q(impersonator=user))
            .order_by("-created_at")[:60])
    return Response([{
        "id": e.id, "action": e.action, "actor": e.actor_repr, "object": e.object_repr,
        "model": e.model_label, "note": e.note, "ip": e.ip, "created_at": e.created_at.isoformat(),
        "by_user": e.actor_id == user.pk, "impersonated": bool(e.impersonator_id),
    } for e in rows])


# ---------------------------------------------------------------- export

def _export_row(u):
    return [u.pk, u.email, u.full_name, u.role, u.status, u.institution_id or "",
            u.institution.name if u.institution_id else "", u.organisation, u.phone,
            u.last_login.isoformat(timespec="minutes") if u.last_login else "",
            u.created_at.isoformat(timespec="minutes")]


@api_view(["GET"])
@permission_classes(ADMIN)
def export(request):
    fmt = "xlsx" if request.GET.get("as") == "xlsx" else "csv"
    qs = _filtered(request)
    rows = (_export_row(u) for u in qs.iterator(chunk_size=500))
    stamp = timezone.localtime().strftime("%Y%m%d-%H%M")
    if fmt == "csv":
        data, ctype = tabular.to_csv(EXPORT_COLUMNS, rows), "text/csv; charset=utf-8"
    else:
        data = tabular.to_xlsx(EXPORT_COLUMNS, rows, title="Users")
        ctype = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    audit.log("users_export", None, model_label="accounts.User", object_pk="export",
              object_repr="users export", note=f"exported {qs.count()} users as {fmt}")
    resp = HttpResponse(data, content_type=ctype)
    resp["Content-Disposition"] = f'attachment; filename="nbte-users-{stamp}.{fmt}"'
    resp["Cache-Control"] = "no-store"
    return resp


@api_view(["GET"])
@permission_classes(ADMIN)
def import_template(request):
    example = ["new.officer@nbte.gov.ng", "New Officer", "ir_officer", "", "active", "", ""]
    data = tabular.to_xlsx(IMPORT_COLUMNS, [example], title="Users", notes=IMPORT_NOTES)
    resp = HttpResponse(data, content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = 'attachment; filename="nbte-users-template.xlsx"'
    resp["Cache-Control"] = "no-store"
    return resp


# ---------------------------------------------------------------- import

def _check_row(row, institutions, seen):
    errors = []
    email = row.get("email", "").strip().lower()
    if not _EMAIL.match(email):
        errors.append("Email is missing or not valid.")
    elif email in seen:
        errors.append("This email appears twice in the file.")
    if not row.get("full_name", "").strip():
        errors.append("Full name is required.")
    role = row.get("role", "").strip()
    if role == SUPERADMIN:
        errors.append("Superadmin accounts cannot be created by import.")
    elif role not in ROLES:
        errors.append(f"Role “{role or '—'}” is not valid. Use one of: {', '.join(r for r in ROLES if r != SUPERADMIN)}.")
    inst = row.get("institution_id", "").strip()
    if inst and inst not in institutions:
        errors.append(f"Institution “{inst}” does not exist.")
    if role == "institution_desk_officer" and not inst:
        errors.append("Institution desk officers need an institution_id.")
    status = row.get("status", "").strip() or "active"
    if status not in ("active", "inactive"):
        errors.append("Status must be active or inactive.")
    return email, errors


def _plan(rows):
    from portal.models import Institution
    institutions = set(Institution.objects.values_list("pk", flat=True))
    existing = {e.lower(): role for e, role in User.objects.values_list("email", "role")}
    seen, out = set(), []
    for i, row in enumerate(rows, start=2):
        email, errors = _check_row(row, institutions, seen)
        if not errors and existing.get(email) == SUPERADMIN:
            errors.append("Protected: superadmin accounts cannot be changed by import.")
        seen.add(email)
        action = "error" if errors else ("update" if email in existing else "create")
        out.append({"row": i, "email": email, "data": {k: row.get(k, "") for k in IMPORT_COLUMNS},
                    "errors": errors, "action": action})
    return out


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
@permission_classes(ADMIN)
def import_preview(request):
    upload = request.FILES.get("file")
    if upload is None:
        raise RuleError("Choose a .csv or .xlsx file.")
    if upload.size > IMPORT_MAX_BYTES:
        raise RuleError("The file is larger than 10 MB.")
    try:
        validate_upload(upload, "tabular")
    except ValidationError as exc:
        raise RuleError(" ".join(exc.messages)) from None
    data = upload.read()
    ext = extension_of(upload.name)
    try:
        headers, rows = tabular.read_rows(data, ext, IMPORT_MAX_ROWS)
    except Exception:
        raise RuleError("The file could not be read. Save it as .xlsx or UTF-8 .csv and try again.") from None
    unknown = [h for h in headers if h and h not in IMPORT_COLUMNS]
    if unknown:
        raise RuleError(f"Unknown column(s): {', '.join(unknown)}. Use the template's columns: {', '.join(IMPORT_COLUMNS)}.")
    missing = [h for h in ("email", "full_name", "role") if h not in headers]
    if missing:
        raise RuleError(f"Missing required column(s): {', '.join(missing)}.")
    if not rows:
        raise RuleError("The file has no rows.")
    if len(rows) > IMPORT_MAX_ROWS:
        raise RuleError(f"At most {IMPORT_MAX_ROWS} rows per file.")
    plan = _plan(rows)
    token = uuid.uuid4().hex
    restricted_storage().save(f"{IMPORT_DIR}/{token}.{ext}", ContentFile(data))
    counts = {"create": 0, "update": 0, "error": 0}
    for p in plan:
        counts[p["action"]] += 1
    counts["total"] = len(plan)
    return Response({"token": f"{token}.{ext}", "counts": counts, "rows": plan[:500], "truncated": len(plan) > 500})


@api_view(["POST"])
@parser_classes([JSONParser])
@permission_classes(ADMIN)
def import_commit(request):
    token = str(request.data.get("token", ""))
    if not re.fullmatch(r"[0-9a-f]{32}\.(csv|xlsx)", token):
        raise RuleError("Preview the file first.")
    store, path = restricted_storage(), f"{IMPORT_DIR}/{token}"
    if not store.exists(path):
        raise RuleError("This preview has expired or was already imported. Upload the file again.")
    with store.open(path, "rb") as fh:
        data = fh.read()
    _, rows = tabular.read_rows(data, token.rsplit(".", 1)[1], IMPORT_MAX_ROWS)
    plan = _plan(rows)
    errors = [p for p in plan if p["action"] == "error"]
    if errors and not request.data.get("skip_errors"):
        raise RuleError(f"{len(errors)} row(s) have errors. Fix them, or choose to skip them.")
    created, updated, credentials = 0, 0, []
    with transaction.atomic():
        for p in plan:
            if p["action"] == "error":
                continue
            d = p["data"]
            fields = {"full_name": d["full_name"].strip(), "role": d["role"].strip(),
                      "institution_id": d.get("institution_id", "").strip() or None,
                      "status": d.get("status", "").strip() or "active",
                      "organisation": d.get("organisation", "").strip(), "phone": d.get("phone", "").strip()}
            if p["action"] == "update":
                User.objects.filter(email__iexact=p["email"]).update(**fields, updated_at=timezone.now())
                updated += 1
            else:
                password = temp_password()
                user = User(email=p["email"], **fields)
                user.password = make_password(password, hasher=TEMP_HASHER)
                user.must_change_password = True
                user.save()
                credentials.append({"email": p["email"], "full_name": fields["full_name"], "temporary_password": password})
                created += 1
    store.delete(path)
    audit.log("users_import", None, model_label="accounts.User", object_pk="import", object_repr="users import",
              note=f"imported users: {created} created, {updated} updated, {len(errors)} skipped")
    return Response({"ok": True, "created": created, "updated": updated, "skipped": len(errors),
                     "credentials": credentials})
