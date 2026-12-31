"""Fixed-window rate limiter on Django's cache (ported from NBTE ICT).

    login      5 failed sign-ins per email + IP per 15 minutes
    reset      3 password-reset e-mails per IP per hour
    enquiry    5 public enquiries per IP per hour
    verify     60 document verifications per IP per hour
"""
import ipaddress

from django.conf import settings
from django.core.cache import cache

LOGIN_FAILURES = (5, 15 * 60)
PASSWORD_RESETS = (3, 60 * 60)
PUBLIC_ENQUIRIES = (5, 60 * 60)
VERIFICATIONS = (60, 60 * 60)


def login_limit():
    from . import config
    return (int(config.get("security.login_attempts", LOGIN_FAILURES[0])), LOGIN_FAILURES[1])


def verify_limit():
    from . import config
    return (int(config.get("documents.verify_rate_per_hour", VERIFICATIONS[0])), VERIFICATIONS[1])


def client_ip(request):
    """Client address from the ONE header the platform proxy sets (else the socket)."""
    header = getattr(settings, "CLIENT_IP_HEADER", "")
    socket_ip = (request.META.get("REMOTE_ADDR") or "").strip()
    raw = (request.META.get(header) or "").split(",")[0].strip() if header else ""
    for candidate in (raw, socket_ip):
        if not candidate:
            continue
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            continue
    return "0.0.0.0"


def _key(scope, ident):
    return f"rl:{scope}:{ident}"


def is_limited(scope, ident, limit):
    return (cache.get(_key(scope, ident)) or 0) >= limit[0]


def hit(scope, ident, limit):
    """Count one hit. Returns True while still within the limit."""
    key = _key(scope, ident)
    if cache.add(key, 1, timeout=limit[1]):
        return True
    try:
        count = cache.incr(key)
    except ValueError:
        cache.set(key, 1, timeout=limit[1])
        count = 1
    return count <= limit[0]


def reset(scope, ident):
    cache.delete(_key(scope, ident))
