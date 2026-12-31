import pytest
from portal.tests.conftest import world  # noqa: F401,E402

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


def test_audit_endpoint_superadmin_only_and_filters(world, auth_as):
    p = world.draft()
    p.title = "Changed"
    p.save()
    assert auth_as(world.u["desk"]).get("/api/v1/audit/").status_code == 403
    r = auth_as(world.u["admin"]).get(f"/api/v1/audit/?model=portal.Project&object={p.id}")
    assert r.status_code == 200
    rows = r.json()["results"]
    assert rows and all(row["model_label"] == "portal.Project" for row in rows)
    assert {"actor", "impersonator", "action", "changes", "created_at", "ip"} <= set(rows[0])
