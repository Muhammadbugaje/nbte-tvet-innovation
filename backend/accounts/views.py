"""Auth endpoints: login, refresh, logout, me, register, password change/reset."""
from django.conf import settings
from django.contrib.auth import password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from core import audit, emails, ratelimit
from core.errors import RuleError

from .models import INDUSTRY, User
from .serializers import UserSerializer


def issue_tokens(user, extra_claims=None, request=None):
    """Token pair for ``user``. A fresh sign-in (``request`` given, not act-as)
    opens a signed-in-device row whose id rides in the ``sid`` claim."""
    from . import center
    refresh = RefreshToken.for_user(user)
    for k, v in (extra_claims or {}).items():
        refresh[k] = v
    if request is not None and "imp_session" not in (extra_claims or {}) and "sid" not in (extra_claims or {}):
        sid = center.new_sid()
        refresh["sid"] = sid
        center.open_session(user, request, sid, refresh["jti"])
    access = refresh.access_token
    return {"access": str(access), "refresh": str(refresh), "user": UserSerializer(user).data}


def _too_many():
    return Response({"ok": False, "error": "Too many attempts. Please wait 15 minutes and try again.",
                     "code": "rate_limited"}, status=status.HTTP_429_TOO_MANY_REQUESTS)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def login(request):
    email = str(request.data.get("email", "")).strip().lower()
    password = str(request.data.get("password", ""))
    ident = f"{email}|{ratelimit.client_ip(request)}"
    if ratelimit.is_limited("login", ident, ratelimit.login_limit()):
        return _too_many()
    user = User.objects.filter(email__iexact=email).select_related("institution").first()
    if user is None or not user.check_password(password):
        ratelimit.hit("login", ident, ratelimit.login_limit())
        raise RuleError("Invalid email or password.")
    if not user.is_active:
        raise RuleError("This account is inactive. Contact the system administrator.")
    ratelimit.reset("login", ident)
    from django.utils import timezone
    User.objects.filter(pk=user.pk).update(last_login=timezone.now())
    audit.log("login", user, actor=user, note="signed in")
    return Response(issue_tokens(user, request=request))


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def refresh(request):
    try:
        token = RefreshToken(str(request.data.get("refresh", "")))
        user = User.objects.filter(pk=token.get("user_id")).first()
        if user is None or not user.is_active:
            raise TokenError("inactive")
        # Keep custom claims (impersonation) on the rotated pair.
        claims = {k: token[k] for k in ("imp_session", "sid") if k in token}
        from . import center
        if claims.get("sid") and center.active(claims["sid"]) is None:
            raise TokenError("device signed out")
        token.blacklist()
    except TokenError:
        return Response({"ok": False, "error": "Your session has expired. Please sign in again.",
                         "code": "token_expired"}, status=status.HTTP_401_UNAUTHORIZED)
    body = issue_tokens(user, claims)
    if claims.get("sid"):
        center.touch_session(claims["sid"], RefreshToken(body["refresh"])["jti"])
    return Response(body)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    from . import center
    try:
        token = RefreshToken(str(request.data.get("refresh", "")))
        sid = token.get("sid")
        token.blacklist()
        if sid:
            row = center.active(sid)
            if row is not None and row.user_id == request.user.pk:
                center.revoke_session(row)
    except TokenError:
        pass
    return Response({"ok": True})


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def me(request):
    from . import center
    if request.method == "PATCH":
        user = request.user
        changed = []
        for field, limit in (("full_name", 160), ("phone", 40), ("organisation", 200)):
            if field in request.data:
                value = str(request.data.get(field) or "").strip()[:limit]
                if field == "full_name" and not value:
                    raise RuleError("Your name cannot be empty.", {"full_name": "Required."})
                setattr(user, field, value)
                changed.append(field)
        if changed:
            user.save(update_fields=[*changed, "updated_at"])
    data = UserSerializer(request.user).data
    data["preferences"] = center.effective_preferences(request.user)
    imp = getattr(request, "impersonator", None)
    if imp is not None:
        data["impersonator"] = {"id": imp.id, "full_name": imp.full_name, "email": imp.email}
    return Response(data)


def _check_password(password, user=None):
    try:
        password_validation.validate_password(password, user)
    except ValidationError as exc:
        raise RuleError(" ".join(exc.messages), {"password": " ".join(exc.messages)})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def register(request):
    """Industry partner self-registration — exactly ONE account per industry."""
    from portal.models import PortalSettings
    if not PortalSettings.current().get("allowSelfRegistration", True):
        raise RuleError("Self-registration is closed. Contact NBTE for an account.", status_code=403)
    d = request.data
    email = str(d.get("email", "")).strip().lower()
    organisation = str(d.get("organisation", "")).strip()
    full_name = str(d.get("fullName", "")).strip()
    password = str(d.get("password", ""))
    account_type = d.get("accountType") if d.get("accountType") in ("organisation", "personal") else "organisation"
    if not organisation:
        raise RuleError("Organisation or trading name is required.", {"organisation": "Required."})
    if not full_name:
        raise RuleError("Your name is required.", {"fullName": "Required."})
    import re
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise RuleError("Enter a valid email address.", {"email": "Enter a valid email address."})
    _check_password(password)
    if User.objects.filter(email__iexact=email).exists():
        raise RuleError("An account with that email already exists. Sign in instead.", {"email": "Already registered."})
    norm = organisation.lower()
    partners = User.objects.filter(role=INDUSTRY, status="active")
    if any((u.organisation or "").strip().lower() == norm or u.full_name.strip().lower() == norm for u in partners):
        raise RuleError(f'An account for "{organisation}" already exists. NBTE allows one user per industry for now '
                        "— contact the administrator if you need access.", {"organisation": "Already registered."})
    with transaction.atomic():
        user = User.objects.create_user(email=email, password=password, full_name=full_name, role=INDUSTRY,
                                        organisation=organisation, phone=str(d.get("phone", "")).strip(),
                                        account_type=account_type)
        from portal.services import record_activity
        record_activity(user.full_name, "Industry partner", f"registered the account for {organisation}", "primary")
    return Response(issue_tokens(user, request=request), status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def password_change(request):
    user = request.user
    if not user.check_password(str(request.data.get("current", ""))):
        raise RuleError("Your current password is not correct.", {"current": "Incorrect."})
    new = str(request.data.get("new", ""))
    _check_password(new, user)
    user.set_password(new)
    user.must_change_password = False
    user.save(update_fields=["password", "must_change_password", "updated_at"])
    audit.log("password_change", user, note="password changed")
    return Response({"ok": True})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def password_reset(request):
    email = str(request.data.get("email", "")).strip().lower()
    ip = ratelimit.client_ip(request)
    if not ratelimit.hit("reset", ip, ratelimit.PASSWORD_RESETS):
        return _too_many()
    user = User.objects.filter(email__iexact=email, status="active").first()
    if user and user.has_usable_password():
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"
        emails.send("Reset your NBTE Innovation Portal password", user.email,
                    f"Hello {user.full_name},\n\nUse this link to choose a new password (valid for 3 days):\n"
                    f"{link}\n\nIf you did not ask for this, ignore this e-mail.\n\nNBTE Innovation & Research")
    return Response({"ok": True, "message": "If that address has an account, a reset link is on its way."})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def password_reset_confirm(request):
    try:
        pk = force_str(urlsafe_base64_decode(str(request.data.get("uid", ""))))
        user = User.objects.get(pk=pk)
    except Exception:
        user = None
    if user is None or not default_token_generator.check_token(user, str(request.data.get("token", ""))):
        raise RuleError("This reset link is invalid or has already been used.")
    password = str(request.data.get("password", ""))
    _check_password(password, user)
    user.set_password(password)
    user.save(update_fields=["password", "updated_at"])
    audit.log("password_reset", user, actor=user, note="password reset by e-mail link")
    return Response({"ok": True})


# ---------------------------------------------------------------- account centre
def _sid(request):
    token = getattr(request, "auth", None)
    try:
        return token.get("sid") if token is not None else None
    except Exception:
        return None


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def preferences(request):
    from . import center
    if request.method == "PATCH":
        return Response(center.merge_preferences(request.user, request.data))
    return Response(center.effective_preferences(request.user))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def sessions(request):
    from . import center
    from .models import UserSession
    sid = _sid(request)
    rows = UserSession.objects.filter(user=request.user, revoked_at__isnull=True)
    return Response({"results": [center.session_json(r, sid) for r in rows]})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def session_revoke(request, sid):
    from django.shortcuts import get_object_or_404

    from . import center
    from .models import UserSession
    row = get_object_or_404(UserSession, pk=sid, user=request.user, revoked_at__isnull=True)
    center.revoke_session(row)
    audit.log("device_signed_out", request.user, note=f"signed out {row.device}")
    return Response({"ok": True})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def sessions_revoke_others(request):
    from . import center
    count = center.revoke_others(request.user, _sid(request))
    if count:
        audit.log("device_signed_out", request.user, note=f"signed out {count} other device(s)")
    return Response({"ok": True, "revoked": count})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def export_my_data(request):
    import json

    from django.http import HttpResponse
    from django.utils import timezone

    from . import center
    if getattr(request, "impersonator", None) is not None:
        raise RuleError("Personal data can only be downloaded by the person themselves, not while acting as them.",
                        status_code=403)
    body = json.dumps(center.export_my_data(request.user), indent=2, ensure_ascii=False, default=str)
    audit.log("data_export", request.user, note="downloaded their personal data")
    resp = HttpResponse(body, content_type="application/json; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="my-nbte-data-{timezone.now():%Y%m%d}.json"'
    return resp


@api_view(["GET", "POST", "DELETE"])
@permission_classes([IsAuthenticated])
def my_deletion_request(request):
    from . import center
    from .models import AccountDeletionRequest
    if request.method == "POST":
        if getattr(request, "impersonator", None) is not None:
            raise RuleError("You cannot request deletion while acting as someone else.", status_code=403)
        req = center.request_deletion(request.user, request.data.get("reason", ""))
        return Response(center.request_json(req), status=status.HTTP_201_CREATED)
    if request.method == "DELETE":
        return Response(center.request_json(center.withdraw(request.user)))
    req = AccountDeletionRequest.objects.filter(user=request.user).first()
    return Response(center.request_json(req) if req else {"status": "none"})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def deletion_requests(request):
    from . import center
    from .models import SUPERADMIN, AccountDeletionRequest
    if request.user.role != SUPERADMIN:
        return Response({"ok": False, "error": "Only a superadmin can see deletion requests."}, status=403)
    qs = AccountDeletionRequest.objects.select_related("user", "decided_by")
    if request.GET.get("status"):
        qs = qs.filter(status=request.GET["status"])
    return Response({"results": [center.request_json(r) for r in qs[:200]]})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def deletion_decide(request, pk):
    from django.shortcuts import get_object_or_404

    from . import center
    from .models import SUPERADMIN, AccountDeletionRequest
    if request.user.role != SUPERADMIN or getattr(request, "impersonator", None) is not None:
        return Response({"ok": False, "error": "Only a superadmin can decide deletion requests."}, status=403)
    req = get_object_or_404(AccountDeletionRequest, pk=pk)
    req = center.decide(req, request.user, request.data.get("decision"), request.data.get("note", ""))
    return Response(center.request_json(req))
