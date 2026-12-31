"""Enquiry routing (spec D10 / F13)."""
import datetime as dt

from django.utils.dateparse import parse_datetime

from . import g

ENQUIRY_REASONS = ["Partnership", "Improvement", "Funding", "Buying", "Research", "Collaboration", "Other"]


def can_route_enquiry(enquiry, project):
    no = lambda m: {"allowed": False, "message": m}  # noqa: E731
    if not project:
        return no("The linked project could not be found.")
    if g(project, "status") != "published":
        return no("The project is not currently published.")
    if not g(enquiry, "consent"):
        return no("The partner did not consent to their details being shared.")
    if g(enquiry, "status") in ("routed", "responded") or g(enquiry, "routed_at"):
        return no("This enquiry has already been routed.")
    if g(enquiry, "status") == "closed":
        return no("A closed enquiry cannot be routed.")
    return {"allowed": True, "message": "Ready to route."}


def _dt(value):
    if isinstance(value, str):
        value = parse_datetime(value)
    return value


def days_between(value, now=None):
    then = _dt(value)
    if not then:
        return 0
    now = now or dt.datetime.now(dt.timezone.utc)
    return (now - then).days


def days_overdue(value, now=None):
    return max(0, days_between(value, now))


def needs_follow_up(enquiry, now=None):
    if g(enquiry, "status") != "routed" or not g(enquiry, "routed_at"):
        return False
    return days_between(g(enquiry, "routed_at"), now) >= 3
