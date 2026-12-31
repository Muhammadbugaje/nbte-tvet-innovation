"""Account centre services: preferences, signed-in devices, my data, deletion.

Ported in spirit from NBTE ICT (accounts/sessions_service.py, accounts/deletion.py)
and eehub (core/privacy.py "download my data"), reshaped for a JWT SPA.

    effective_preferences(user) -> dict           merge_preferences(user, patch) -> dict
    open_session(user, request) -> sid            touch_session(sid, new_jti) -> UserSession | None
    revoke_session(row) / revoke_others(user, keep_sid) -> int
    export_my_data(user) -> dict
    request_deletion(user, reason) / withdraw(user) / decide(req, by, decision, note)
"""
from __future__ import annotations

import copy
import re
import uuid

from django.db import transaction
from django.utils import timezone

from core.errors import RuleError

from .models import SUPERADMIN, AccountDeletionRequest, UserSession

# ---------------------------------------------------------------- preferences
DEFAULT_PREFERENCES = {
    "theme": "system",
    "density": "comfortable",
    "palette": "green",
    "reduce_motion": False,
    "landing": "dashboard",
    "notifications": {
        "email": {"projects": True, "enquiries": True, "announcements": False},
        "sound": False,
    },
}
CHOICES = {
    "theme": ("system", "light", "dark"),
    "density": ("comfortable", "compact"),
    "palette": ("green", "blue", "gold", "teal", "plum", "graphite"),
    "landing": ("dashboard", "projects", "notifications"),
}


def _deep_merge(base, patch):
    out = copy.deepcopy(base)
    for key, value in (patch or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _deep_merge(out[key], value)
        else:
            out[key] = value
    return out


def _validate(patch, schema, path=""):
    if not isinstance(patch, dict):
        raise RuleError(f"“{path or 'preferences'}” must be an object.")
    for key, value in patch.items():
        where = f"{path}{key}"
        if key not in schema:
            raise RuleError(f"Unknown preference “{where}”.", {where: "Unknown preference."})
        default = schema[key]
        if isinstance(default, dict):
            _validate(value, default, where + ".")
        elif isinstance(default, bool):
            if not isinstance(value, bool):
                raise RuleError(f"“{where}” must be true or false.", {where: "Must be true or false."})
        elif key in CHOICES and not path:
            if value not in CHOICES[key]:
                raise RuleError(f"“{where}” must be one of: {', '.join(CHOICES[key])}.",
                                {where: f"Choose one of: {', '.join(CHOICES[key])}."})


def effective_preferences(user):
    return _deep_merge(DEFAULT_PREFERENCES, user.preferences or {})


def merge_preferences(user, patch):
    _validate(patch, DEFAULT_PREFERENCES)
    user.preferences = _deep_merge(user.preferences or {}, patch)
    user.save(update_fields=["preferences", "updated_at"])
    return effective_preferences(user)


def wants_email(user, category):
    if not category:
        return True
    return bool(effective_preferences(user)["notifications"]["email"].get(category, True))


# ---------------------------------------------------------------- devices
_BROWSERS = ((r"EdgA?/|Edg/|EdgiOS/", "Edge"), (r"OPR/|Opera", "Opera"), (r"SamsungBrowser/", "Samsung Internet"),
             (r"FxiOS/|Firefox/", "Firefox"), (r"CriOS/|Chrome/|Chromium/", "Chrome"), (r"Safari/", "Safari"))
_SYSTEMS = ((r"iPhone", "iPhone"), (r"iPad", "iPad"), (r"Android", "Android"), (r"CrOS", "ChromeOS"),
            (r"Windows", "Windows"), (r"Macintosh|Mac OS X", "macOS"), (r"Linux", "Linux"))


def device_label(user_agent):
    """'Chrome on Windows' from a User-Agent; never raises (copied from NBTE ICT)."""
    ua = user_agent or ""
    if not ua.strip():
        return "Unknown device"
    browser = next((n for p, n in _BROWSERS if re.search(p, ua)), None)
    system = next((n for p, n in _SYSTEMS if re.search(p, ua)), None)
    if browser and system:
        return f"{browser} on {system}"
    return browser or system or "Unknown device"


def new_sid():
    return uuid.uuid4().hex


def open_session(user, request, sid, jti):
    from core import config, ratelimit
    ua = (request.META.get("HTTP_USER_AGENT", "") if request is not None else "")[:300]
    row = UserSession.objects.create(id=sid, user=user, jti=jti, device=device_label(ua), user_agent=ua,
                                     ip=ratelimit.client_ip(request) if request is not None else "")
    limit = int(config.get("security.max_devices", 10))
    live = list(UserSession.objects.filter(user=user, revoked_at__isnull=True).order_by("-last_seen_at"))
    for old in live[limit:]:
        revoke_session(old)
    return row


def active(sid):
    return UserSession.objects.filter(pk=sid, revoked_at__isnull=True).first()


def touch_session(sid, new_jti):
    row = active(sid)
    if row is not None:
        UserSession.objects.filter(pk=sid).update(jti=new_jti, last_seen_at=timezone.now())
    return row


def _blacklist(jti):
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
    for tok in OutstandingToken.objects.filter(jti=jti):
        BlacklistedToken.objects.get_or_create(token=tok)


def revoke_session(row):
    if row.revoked_at is None:
        row.revoked_at = timezone.now()
        row.save(update_fields=["revoked_at"])
    _blacklist(row.jti)


def revoke_others(user, keep_sid):
    rows = list(UserSession.objects.filter(user=user, revoked_at__isnull=True).exclude(pk=keep_sid))
    for row in rows:
        revoke_session(row)
    return len(rows)


def revoke_all(user):
    return revoke_others(user, keep_sid=None)


def session_json(row, current_sid=None):
    return {"id": row.id, "device": row.device, "ip": row.ip, "created_at": row.created_at.isoformat(),
            "last_seen_at": row.last_seen_at.isoformat(), "current": row.id == current_sid}


# ---------------------------------------------------------------- my data
def export_my_data(user):
    """Everything the portal holds about this person — never anyone else's records."""
    from core import config
    from core.models import AuditLogEntry
    from portal.models import Enquiry, Notification

    from .serializers import UserSerializer

    notes = Notification.objects.filter(recipient=user).order_by("-created_at")[:500]
    enquiries = Enquiry.objects.filter(partner=user) | Enquiry.objects.filter(email__iexact=user.email)
    data = {
        "generated_at": timezone.now().isoformat(),
        "about": "Your personal data held by the NBTE TVET Innovation Portal.",
        "profile": UserSerializer(user).data,
        "preferences": effective_preferences(user),
        "devices": [session_json(s) for s in user.sessions.all()],
        "notifications": [{"title": n.title, "body": n.body, "created_at": n.created_at.isoformat()} for n in notes],
        "enquiries": [{"reference": e.reference, "project_title": e.project_title, "organisation": e.organisation,
                       "email": e.email, "partner_id": e.partner_id, "message": e.message, "status": e.status,
                       "messages": e.messages, "created_at": e.created_at.isoformat()}
                      for e in enquiries.distinct().order_by("-created_at")],
        "deletion_requests": [{"status": r.status, "reason": r.reason, "created_at": r.created_at.isoformat()}
                              for r in user.deletion_requests.all()],
        "audit": [],
    }
    if config.get("privacy.export_includes_audit", True):
        data["audit"] = [{"action": a.action, "what": a.object_repr, "note": a.note, "at": a.created_at.isoformat()}
                         for a in AuditLogEntry.objects.filter(actor=user).order_by("-created_at")[:1000]]
    return data


# ---------------------------------------------------------------- deletion
def open_request(user):
    return AccountDeletionRequest.objects.filter(user=user, status=AccountDeletionRequest.PENDING).first()


def request_deletion(user, reason=""):
    if user.role == SUPERADMIN:
        raise RuleError("A superadmin account cannot be closed this way. Ask another superadmin to deactivate it.")
    if open_request(user):
        raise RuleError("You already have a deletion request waiting for a decision.")
    from portal.services import notify
    req = AccountDeletionRequest.objects.create(user=user, reason=str(reason or "")[:2000])
    notify(SUPERADMIN, "Account deletion requested", f"{user.full_name} ({user.email}) asked to close their account.",
           "warning", link="/settings/account-requests", category="announcements")
    return req


def withdraw(user):
    req = open_request(user)
    if req is None:
        raise RuleError("There is no open deletion request to withdraw.")
    req.status = AccountDeletionRequest.WITHDRAWN
    req.decided_at = timezone.now()
    req.save(update_fields=["status", "decided_at"])
    return req


@transaction.atomic
def decide(req, by, decision, note=""):
    if req.status != AccountDeletionRequest.PENDING:
        raise RuleError("This request has already been decided.")
    if decision not in ("approve", "decline"):
        raise RuleError("Decision must be approve or decline.", {"decision": "Choose approve or decline."})
    req.decided_by, req.decided_at, req.decision_note = by, timezone.now(), str(note or "")[:255]
    if decision == "decline":
        req.status = AccountDeletionRequest.DECLINED
        req.save()
        return req
    req.status = AccountDeletionRequest.APPROVED
    req.save()
    user = req.user
    # Switch the account off and blank optional personal fields; records NBTE must keep stay.
    user.status = "inactive"
    user.phone = ""
    user.preferences = {}
    if user.avatar:
        user.avatar.delete(save=False)
    user.avatar = ""
    user.save()
    revoke_all(user)
    return req


def request_json(req):
    return {"id": req.id, "status": req.status, "reason": req.reason, "created_at": req.created_at.isoformat(),
            "decided_at": req.decided_at.isoformat() if req.decided_at else None,
            "decision_note": req.decision_note,
            "decided_by": req.decided_by.full_name if req.decided_by else None,
            "user": {"id": req.user_id, "full_name": req.user.full_name, "email": req.user.email,
                     "role": req.user.role}}
