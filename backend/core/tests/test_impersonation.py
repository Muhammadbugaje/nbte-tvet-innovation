import datetime as dt

import pytest
from django.utils import timezone

from core.models import AuditLogEntry, ImpersonationSession

pytestmark = pytest.mark.django_db
OK = {"reason": "Support ticket 42", "password": "Passw0rd!x"}


def bearer(api, token):
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return api


def test_non_superadmin_cannot_impersonate(world, auth_as):
    r = auth_as(world.u["desk"]).post(f"/api/v1/impersonate/{world.u['inst'].id}/", {"reason": "Support ticket", "password": "Passw0rd!x"}, format="json")
    assert r.status_code == 403


def test_cannot_impersonate_self_or_inactive(world, auth_as):
    c = auth_as(world.u["admin"])
    assert c.post(f"/api/v1/impersonate/{world.u['admin'].id}/", OK, format="json").status_code == 400
    world.u["ir"].status = "inactive"
    world.u["ir"].save()
    assert c.post(f"/api/v1/impersonate/{world.u['ir'].id}/", OK, format="json").status_code == 404


def test_impersonation_audit_records_real_actor(world, auth_as, api):
    r = auth_as(world.u["admin"]).post(f"/api/v1/impersonate/{world.u['inst'].id}/",
                                       {"reason": "Support ticket 42", "password": "Passw0rd!x", "mode": "write"}, format="json")
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["user"]["id"] == world.u["inst"].id
    assert body["impersonator"]["id"] == world.u["admin"].id
    c = bearer(api, body["access"])
    me = c.get("/api/v1/auth/me/").json()
    assert me["id"] == world.u["inst"].id and me["impersonator"]["id"] == world.u["admin"].id

    p = world.draft()
    assert c.patch(f"/api/v1/projects/{p.id}/", {"title": "Edited while acting"}, format="json").status_code == 200
    entry = AuditLogEntry.objects.filter(model_label="portal.Project", object_pk=p.id, action="update").latest("created_at")
    assert entry.actor_id == world.u["inst"].id
    assert entry.impersonator_id == world.u["admin"].id
    assert AuditLogEntry.objects.filter(action="impersonation_start").exists()


def test_stop_returns_admin_and_ends_session(world, auth_as, api):
    body = auth_as(world.u["admin"]).post(f"/api/v1/impersonate/{world.u['inst'].id}/", OK, format="json").json()
    c = bearer(api, body["access"])
    r = c.post("/api/v1/impersonate/stop/")
    assert r.status_code == 200
    assert r.json()["user"]["id"] == world.u["admin"].id
    assert ImpersonationSession.objects.get().ended_at is not None
    # the old act-as token no longer works
    assert bearer(api, body["access"]).get("/api/v1/auth/me/").status_code == 401


def test_expired_session_refused(world, auth_as, api):
    body = auth_as(world.u["admin"]).post(f"/api/v1/impersonate/{world.u['inst'].id}/", OK, format="json").json()
    ImpersonationSession.objects.update(expires_at=timezone.now() - dt.timedelta(minutes=1))
    assert bearer(api, body["access"]).get("/api/v1/auth/me/").status_code == 401


def test_cannot_chain_impersonation(world, auth_as, api, make_user):
    body = auth_as(world.u["admin"]).post(f"/api/v1/impersonate/{world.u['desk'].id}/", OK, format="json").json()
    r = bearer(api, body["access"]).post(f"/api/v1/impersonate/{world.u['inst'].id}/", OK, format="json")
    assert r.status_code == 403
