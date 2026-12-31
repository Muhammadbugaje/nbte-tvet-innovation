from django.db.models import Q
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.models import SUPERADMIN
from accounts.permissions import HasRole

from .models import AuditLogEntry


@api_view(["GET"])
@permission_classes([HasRole(SUPERADMIN)])
def audit_list(request):
    """Audit trail viewer: ?model=&object=&actor=&action=&q=&page=  (50 per page)."""
    qs = AuditLogEntry.objects.select_related("actor", "impersonator")
    g = request.GET
    if g.get("model"):
        qs = qs.filter(model_label=g["model"])
    if g.get("object"):
        qs = qs.filter(object_pk=g["object"])
    if g.get("actor"):
        qs = qs.filter(actor_id=g["actor"])
    if g.get("action"):
        qs = qs.filter(action=g["action"])
    if g.get("q"):
        qs = qs.filter(Q(object_repr__icontains=g["q"]) | Q(actor_repr__icontains=g["q"]) | Q(note__icontains=g["q"]))
    try:
        page = max(1, int(g.get("page", 1)))
    except ValueError:
        page = 1
    total = qs.count()
    rows = qs[(page - 1) * 50: page * 50]
    return Response({"count": total, "page": page, "results": [{
        "id": e.id, "actor": e.actor.full_name if e.actor else e.actor_repr,
        "impersonator": e.impersonator.full_name if e.impersonator else None, "action": e.action,
        "model_label": e.model_label, "object_pk": e.object_pk, "object_repr": e.object_repr, "changes": e.changes,
        "note": e.note, "ip": e.ip, "created_at": e.created_at.isoformat()} for e in rows]})


# ---------------------------------------------------------------- smart settings
def _superadmin_only(request):
    from accounts.models import SUPERADMIN
    if request.user.role != SUPERADMIN:
        return Response({"ok": False, "error": "Only a superadmin can manage system settings.",
                         "code": "forbidden"}, status=403)
    return None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def config_list(request):
    from . import config
    denied = _superadmin_only(request)
    return denied or Response({"groups": config.grouped()})


@api_view(["PATCH", "PUT"])
@permission_classes([IsAuthenticated])
def config_update(request, key):
    from . import config
    denied = _superadmin_only(request)
    if denied:
        return denied
    try:
        config.set_value(key, request.data.get("value"), actor=request.user)
        return Response(config.describe(key))
    except config.UnknownSetting:
        return Response({"ok": False, "error": "Unknown setting.", "code": "not_found"}, status=404)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def config_reset(request, key):
    from . import config
    denied = _superadmin_only(request)
    if denied:
        return denied
    try:
        config.reset(key, actor=request.user)
        return Response(config.describe(key))
    except config.UnknownSetting:
        return Response({"ok": False, "error": "Unknown setting.", "code": "not_found"}, status=404)
