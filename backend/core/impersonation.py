"""Super-admin impersonation ("act as") — ported from NBTE ICT core/impersonation*.py.

The SPA uses JWTs, so instead of a session key the act-as identity lives in
the token: ``POST /api/v1/impersonate/<user_id>/`` opens an audited,
time-boxed ``ImpersonationSession`` and returns tokens for the target user
carrying ``imp_session=<id>``. The authentication class checks the session
on every request (ended/expired → 401) and puts the real superadmin on the
request context, so every audit row names both people.

* Only a superadmin (signed in as themselves) can start one — no chaining.
* Sessions expire after ``IMPERSONATION_MAX_MINUTES`` (default 30).
* ``POST /api/v1/impersonate/stop/`` ends it and returns the superadmin's own tokens.
"""
import datetime as dt

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import audit
from .errors import RuleError


def active_session(session_id, target):
    from .models import ImpersonationSession
    return (ImpersonationSession.objects.select_related("staff")
            .filter(pk=session_id, target=target, ended_at__isnull=True, expires_at__gt=timezone.now())
            .first())


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def start(request, user_id):
    from accounts.models import SUPERADMIN, User
    from accounts.serializers import UserSerializer
    from accounts.views import issue_tokens

    from .models import ImpersonationSession

    if getattr(request, "impersonator", None) is not None or request.user.role != SUPERADMIN:
        return Response({"ok": False, "error": "Only a superadmin can act as another user."}, status=403)
    target = get_object_or_404(User.objects.filter(status="active"), pk=user_id)
    if target.pk == request.user.pk:
        raise RuleError("You are already yourself.")
    from . import config
    minutes = max(1, int(config.get("security.impersonation_minutes", settings.IMPERSONATION_MAX_MINUTES)))
    now = timezone.now()
    session = ImpersonationSession.objects.create(
        staff=request.user, target=target, reason=str(request.data.get("reason", ""))[:255] or "Support / testing",
        started_at=now, expires_at=now + dt.timedelta(minutes=minutes))
    audit.log("impersonation_start", target, actor=request.user,
              note=f"act-as started ({minutes} min): {session.reason}")
    body = issue_tokens(target, {"imp_session": session.pk})
    body["impersonator"] = UserSerializer(request.user).data
    body["expires_at"] = session.expires_at.isoformat()
    return Response(body)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def stop(request):
    from accounts.views import issue_tokens

    from .models import ImpersonationSession

    staff = getattr(request, "impersonator", None)
    if staff is None:
        raise RuleError("You are not acting as anyone.")
    session_id = request.auth.get("imp_session") if request.auth else None
    ImpersonationSession.objects.filter(pk=session_id).update(ended_at=timezone.now())
    audit.log("impersonation_stop", request.user, actor=staff, note="act-as ended")
    return Response(issue_tokens(staff))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def sessions(request):
    from accounts.models import SUPERADMIN

    from .models import ImpersonationSession
    if request.user.role != SUPERADMIN:
        return Response({"ok": False, "error": "Only a superadmin can see act-as sessions."}, status=403)
    rows = ImpersonationSession.objects.select_related("staff", "target")[:100]
    return Response([{"id": s.id, "staff": s.staff.full_name, "target": s.target.full_name,
                      "target_email": s.target.email, "reason": s.reason, "started_at": s.started_at.isoformat(),
                      "expires_at": s.expires_at.isoformat(),
                      "ended_at": s.ended_at.isoformat() if s.ended_at else None} for s in rows])
