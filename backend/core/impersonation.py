"""Super-admin impersonation ("act as") — NBTE ICT 'view as' design + eehub-2 guard.

The SPA uses JWTs, so the act-as identity lives in the token:
``POST /api/v1/impersonate/<user_id>/`` opens an audited, time-boxed
``ImpersonationSession`` and returns tokens for the target user carrying
``imp_session=<id>``. The authentication class checks the session on every
request (ended/expired → 401), logs the request, enforces the guard below and
puts the real superadmin on the request context, so every audit row names both.

Starting one needs:
* a superadmin signed in as themselves (no chaining), never targeting another superadmin;
* a reason (≥ 5 characters — "the complaint or phone call");
* the superadmin's own password again (5 wrong tries per 15 minutes → 429).

Sessions are **read-only by default**. "Can make changes" mode must be asked
for and allowed by ``security.impersonation_allow_write``. Even then the
guard blocks what only the account owner should do: passwords, devices,
preferences, personal data export, account deletion, the Data Hub, user
administration, smart settings and starting another act-as.
"""
import datetime as dt

from django.conf import settings
from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import exceptions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import audit, ratelimit
from .errors import RuleError

SAFE = ("GET", "HEAD", "OPTIONS")
ALWAYS_ALLOWED = ("/api/v1/impersonate/stop/", "/api/v1/auth/refresh/", "/api/v1/auth/logout/")
WRITES = ("POST", "PUT", "PATCH", "DELETE")
# (path prefix, methods blocked) — None = every method, reads included.
SENSITIVE = (
    ("/api/v1/auth/password/", None),
    ("/api/v1/auth/sessions/", WRITES),
    ("/api/v1/auth/me/preferences/", WRITES),
    ("/api/v1/auth/me/export/", None),
    ("/api/v1/auth/me/deletion-request/", WRITES),
    ("/api/v1/auth/deletion-requests/", WRITES),
    ("/api/v1/datahub/", None),
    ("/api/v1/users/", WRITES),
    ("/api/v1/config/", WRITES),
    ("/api/v1/permissions/", WRITES),
    ("/api/v1/impersonate/", WRITES),
)
REAUTH_LIMIT = (5, 15 * 60)


class ReadOnlyImpersonation(exceptions.PermissionDenied):
    default_detail = "This act-as session is read-only. Return to your account to make changes."
    default_code = "read_only_impersonation"


class BlockedWhileActing(exceptions.PermissionDenied):
    default_detail = "Only the account owner can do this — not while acting as them."
    default_code = "blocked_while_acting"


def _now():
    return timezone.now()


def active_session(session_id, target):
    """The live session, or None. An expired one is closed with end_reason='expired'."""
    from .models import ImpersonationSession
    session = (ImpersonationSession.objects.select_related("staff")
               .filter(pk=session_id, target=target, ended_at__isnull=True).first())
    if session is None:
        return None
    if session.expires_at <= _now():
        ImpersonationSession.objects.filter(pk=session.pk, ended_at__isnull=True).update(
            ended_at=session.expires_at, end_reason="expired")
        audit.log("impersonation_stop", target, actor=session.staff, note="act-as expired")
        return None
    return session


def guard(request, session):
    """Raise when an act-as session may not make this request; otherwise log it."""
    path, method = request.path, request.method.upper()
    if path not in ALWAYS_ALLOWED:
        for prefix, methods in SENSITIVE:
            if path.startswith(prefix) and (methods is None or method in methods):
                raise BlockedWhileActing()
        if session.mode != session.WRITE and method not in SAFE:
            raise ReadOnlyImpersonation()
    _record(session, method, path)


def _record(session, method, path):
    from .models import ImpersonationSession
    log = list(session.page_log or [])
    if len(log) < ImpersonationSession.PAGE_LOG_CAP:
        log.append({"m": method, "p": path[:200], "t": _now().isoformat(timespec="seconds")})
    ImpersonationSession.objects.filter(pk=session.pk).update(request_count=F("request_count") + 1, page_log=log)
    session.page_log = log


def _session_json(s, detail=False):
    live = s.ended_at is None and s.expires_at > _now()
    body = {
        "id": s.id, "staff": s.staff.full_name, "staff_email": s.staff.email,
        "target": s.target.full_name, "target_email": s.target.email, "target_role": s.target.role,
        "reason": s.reason, "mode": s.mode,
        "minutes": round((s.expires_at - s.started_at).total_seconds() / 60),
        "started_at": s.started_at.isoformat(), "expires_at": s.expires_at.isoformat(),
        "ended_at": s.ended_at.isoformat() if s.ended_at else None,
        "end_reason": s.end_reason or ("" if live else "expired"),
        "request_count": s.request_count, "live": live, "ip": s.ip,
    }
    if detail:
        body["page_log"] = s.page_log or []
    return body


def _require_superadmin(request):
    from accounts.models import SUPERADMIN
    if getattr(request, "impersonator", None) is not None or request.user.role != SUPERADMIN:
        raise RuleError("Only a superadmin can manage act-as sessions.", status_code=403)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def start(request, user_id):
    from accounts.models import SUPERADMIN, User
    from accounts.serializers import UserSerializer
    from accounts.views import issue_tokens

    from . import config
    from .models import ImpersonationSession

    if getattr(request, "impersonator", None) is not None or request.user.role != SUPERADMIN:
        return Response({"ok": False, "error": "Only a superadmin can act as another user."}, status=403)
    target = get_object_or_404(User.objects.filter(status="active"), pk=user_id)
    if target.pk == request.user.pk:
        raise RuleError("You are already yourself.")
    if target.role == SUPERADMIN:
        audit.log("impersonation_refused", target, actor=request.user, note="refused: target is a superadmin")
        raise RuleError("Superadmin accounts are protected — nobody can act as them.", status_code=403)

    reason = str(request.data.get("reason", "")).strip()
    if len(reason) < 5:
        raise RuleError("Give a reason (at least 5 characters) — for example the complaint or phone call.",
                        field_errors={"reason": "Required."})

    ident = f"{request.user.pk}|{ratelimit.client_ip(request)}"
    if ratelimit.is_limited("reauth", ident, REAUTH_LIMIT):
        return Response({"ok": False, "error": "Too many wrong passwords. Wait 15 minutes and try again.",
                         "code": "rate_limited"}, status=429)
    if not request.user.check_password(str(request.data.get("password", ""))):
        ratelimit.hit("reauth", ident, REAUTH_LIMIT)
        audit.log("impersonation_refused", target, actor=request.user, note="refused: wrong password")
        return Response({"ok": False, "error": "That password is not right.", "code": "reauth_failed",
                         "field_errors": {"password": "Not right."}}, status=403)
    ratelimit.reset("reauth", ident)

    mode = ImpersonationSession.WRITE if request.data.get("mode") == "write" else ImpersonationSession.READ
    if mode == ImpersonationSession.WRITE and not config.get("security.impersonation_allow_write", True):
        raise RuleError("Act-as sessions are read-only on this portal (Settings → Security).", status_code=403)

    cap = max(1, int(config.get("security.impersonation_minutes", settings.IMPERSONATION_MAX_MINUTES)))
    try:
        asked = int(request.data.get("minutes") or cap)
    except (TypeError, ValueError):
        asked = cap
    minutes = max(1, min(cap, asked))
    now = _now()
    # One live session per superadmin: starting a new one closes the old.
    ImpersonationSession.objects.filter(staff=request.user, ended_at__isnull=True).update(
        ended_at=now, end_reason="stopped")
    session = ImpersonationSession.objects.create(
        staff=request.user, target=target, reason=reason[:255], mode=mode,
        started_at=now, expires_at=now + dt.timedelta(minutes=minutes), ip=ratelimit.client_ip(request))
    audit.log("impersonation_start", target, actor=request.user,
              note=f"act-as started ({'read-only' if mode == 'read' else 'can make changes'}, {minutes} min): {reason}")
    body = issue_tokens(target, {"imp_session": session.pk})
    body["impersonator"] = UserSerializer(request.user).data
    body["expires_at"] = session.expires_at.isoformat()
    body["session"] = _session_json(session)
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
    s = ImpersonationSession.objects.filter(pk=session_id).first()
    ImpersonationSession.objects.filter(pk=session_id, ended_at__isnull=True).update(
        ended_at=_now(), end_reason="stopped")
    audit.log("impersonation_stop", request.user, actor=staff,
              note=f"act-as ended ({s.request_count if s else 0} requests)")
    return Response(issue_tokens(staff))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def sessions(request):
    from .models import ImpersonationSession
    _require_superadmin(request)
    rows = ImpersonationSession.objects.select_related("staff", "target")[:100]
    return Response([_session_json(s) for s in rows])


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def session_detail(request, pk):
    from .models import ImpersonationSession
    _require_superadmin(request)
    s = get_object_or_404(ImpersonationSession.objects.select_related("staff", "target"), pk=pk)
    return Response(_session_json(s, detail=True))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def session_end(request, pk):
    from .models import ImpersonationSession
    _require_superadmin(request)
    s = get_object_or_404(ImpersonationSession.objects.select_related("staff", "target"), pk=pk)
    if s.ended_at is None:
        ImpersonationSession.objects.filter(pk=pk).update(ended_at=_now(), end_reason="ended_by_admin")
        audit.log("impersonation_stop", s.target, actor=request.user,
                  note=f"act-as by {s.staff.email} ended by an administrator")
        s.refresh_from_db()
    return Response(_session_json(s))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def people(request):
    """Accounts a superadmin may act as (never another superadmin)."""
    from accounts.models import SUPERADMIN, User
    _require_superadmin(request)
    qs = User.objects.filter(status="active").exclude(role=SUPERADMIN).select_related("institution")
    for term in str(request.GET.get("q", "")).split()[:5]:
        qs = qs.filter(Q(full_name__icontains=term) | Q(email__icontains=term)
                       | Q(organisation__icontains=term) | Q(institution__name__icontains=term))
    role = request.GET.get("role")
    if role:
        qs = qs.filter(role=role)
    return Response([{
        "id": u.id, "full_name": u.full_name, "email": u.email, "role": u.role,
        "organisation": u.organisation or (u.institution.name if u.institution_id else ""),
        "last_login": u.last_login.isoformat() if u.last_login else None,
    } for u in qs.order_by("full_name")[:200]])
