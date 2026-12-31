import pytest

from core import audit, context
from core.models import AuditLogEntry

pytestmark = pytest.mark.django_db


def test_update_writes_diff_and_redacts_password(make_user):
    u = make_user(email="a@x.ng")
    before = AuditLogEntry.objects.count()
    u.full_name = "Renamed"
    u.set_password("Another-Pass-1")
    u.save()
    entry = AuditLogEntry.objects.filter(model_label="accounts.User", action="update").latest("created_at")
    assert AuditLogEntry.objects.count() == before + 1
    assert entry.changes["full_name"]["new"] == "Renamed"
    assert entry.changes["password"] == {"old": "***", "new": "***"}


def test_explicit_log_records_actor_and_impersonator(make_user):
    boss = make_user("superadmin", email="boss@x.ng")
    target = make_user("institution_desk_officer", email="t@x.ng")
    token = context.begin(actor=target, impersonator=boss, ip="10.0.0.1")
    try:
        e = audit.log("publish", target, note="x")
    finally:
        context.end(token)
    assert e.actor_id == target.id
    assert e.impersonator_id == boss.id
    assert e.ip == "10.0.0.1"
