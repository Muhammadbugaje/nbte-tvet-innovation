"""Act-as v2: reason + password re-check, read-only by default, sensitive-action
guard, rank protection, page log and end reasons (NBTE ICT 'view as' design,
eehub-2 guard)."""
import datetime as dt

import pytest
from django.utils import timezone

from core.models import AuditLogEntry, ImpersonationSession

pytestmark = pytest.mark.django_db
PW = "Passw0rd!x"


def bearer(api, token):
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return api


def start(auth_as, admin, target, **body):
    payload = {"reason": "Support ticket 42", "password": PW, **body}
    return auth_as(admin).post(f"/api/v1/impersonate/{target.id}/", payload, format="json")


def test_reason_is_required(world, auth_as):
    r = start(auth_as, world.u["admin"], world.u["inst"], reason="hi")
    assert r.status_code == 400
    assert "reason" in r.json()["error"].lower()


def test_password_is_rechecked(world, auth_as):
    r = start(auth_as, world.u["admin"], world.u["inst"], password="wrong")
    assert r.status_code == 403
    assert r.json().get("code") == "reauth_failed"
    assert not ImpersonationSession.objects.exists()
    assert AuditLogEntry.objects.filter(action="impersonation_refused").exists()


def test_repeated_wrong_passwords_are_rate_limited(world, auth_as):
    for _ in range(5):
        start(auth_as, world.u["admin"], world.u["inst"], password="wrong")
    r = start(auth_as, world.u["admin"], world.u["inst"])
    assert r.status_code == 429


def test_cannot_act_as_another_superadmin(world, auth_as, make_user):
    other = make_user("superadmin", email="admin2@nbte.gov.ng")
    assert start(auth_as, world.u["admin"], other).status_code == 403


def test_default_session_is_read_only(world, auth_as, api):
    r = start(auth_as, world.u["admin"], world.u["inst"])
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["session"]["mode"] == "read"
    c = bearer(api, body["access"])
    assert c.get("/api/v1/projects/").status_code == 200
    p = world.draft()
    w = c.patch(f"/api/v1/projects/{p.id}/", {"title": "nope"}, format="json")
    assert w.status_code == 403
    assert w.json().get("code") == "read_only_impersonation"
    # leaving is always allowed
    assert c.post("/api/v1/impersonate/stop/").status_code == 200


def test_minutes_are_capped_by_setting(world, auth_as):
    body = start(auth_as, world.u["admin"], world.u["inst"], minutes=999).json()
    s = ImpersonationSession.objects.get()
    assert (s.expires_at - s.started_at) <= dt.timedelta(minutes=30, seconds=1)
    body2 = start(auth_as, world.u["admin"], world.u["ir"], minutes=10)
    assert body2.status_code == 200
    s2 = ImpersonationSession.objects.order_by("-started_at").first()
    assert abs((s2.expires_at - s2.started_at) - dt.timedelta(minutes=10)) < dt.timedelta(seconds=2)
    assert body["session"]["minutes"] == 30


def test_write_mode_still_blocks_sensitive_actions(world, auth_as, api):
    body = start(auth_as, world.u["admin"], world.u["inst"], mode="write").json()
    assert body["session"]["mode"] == "write"
    c = bearer(api, body["access"])
    p = world.draft()
    assert c.patch(f"/api/v1/projects/{p.id}/", {"title": "ok"}, format="json").status_code == 200
    blocked = [
        ("post", "/api/v1/auth/password/change/", {"current_password": PW, "new_password": "Xx-123456789"}),
        ("post", "/api/v1/auth/sessions/revoke-others/", {}),
        ("patch", "/api/v1/auth/me/preferences/", {"theme": "dark"}),
        ("get", "/api/v1/auth/me/export/", None),
        ("post", "/api/v1/auth/me/deletion-request/", {"reason": "x"}),
        ("get", "/api/v1/datahub/tables/", None),
    ]
    for method, path, data in blocked:
        r = getattr(c, method)(path, data, format="json") if data is not None else getattr(c, method)(path)
        assert r.status_code == 403, (path, r.status_code)
        assert r.json().get("code") == "blocked_while_acting", path


def test_write_mode_can_be_disabled_by_setting(world, auth_as):
    from core.models import ConfigEntry
    ConfigEntry.objects.create(key="security.impersonation_allow_write", value=False)
    assert start(auth_as, world.u["admin"], world.u["inst"], mode="write").status_code == 403


def test_pages_are_logged_and_listed(world, auth_as, api):
    body = start(auth_as, world.u["admin"], world.u["inst"]).json()
    c = bearer(api, body["access"])
    c.get("/api/v1/projects/")
    c.get("/api/v1/auth/me/")
    s = ImpersonationSession.objects.get()
    assert s.request_count >= 2
    assert any(e["p"] == "/api/v1/projects/" for e in s.page_log)
    c.post("/api/v1/impersonate/stop/")
    rows = auth_as(world.u["admin"]).get("/api/v1/impersonate/sessions/").json()
    assert rows[0]["mode"] == "read" and rows[0]["end_reason"] == "stopped"
    assert rows[0]["request_count"] >= 2
    detail = auth_as(world.u["admin"]).get(f"/api/v1/impersonate/sessions/{s.id}/").json()
    assert detail["page_log"][0]["p"]


def test_expired_session_records_end_reason(world, auth_as, api):
    body = start(auth_as, world.u["admin"], world.u["inst"]).json()
    ImpersonationSession.objects.update(expires_at=timezone.now() - dt.timedelta(minutes=1))
    assert bearer(api, body["access"]).get("/api/v1/auth/me/").status_code == 401
    s = ImpersonationSession.objects.get()
    assert s.end_reason == "expired" and s.ended_at is not None


def test_admin_can_end_any_live_session(world, auth_as, api):
    body = start(auth_as, world.u["admin"], world.u["inst"]).json()
    s = ImpersonationSession.objects.get()
    r = auth_as(world.u["admin"]).post(f"/api/v1/impersonate/sessions/{s.id}/end/")
    assert r.status_code == 200
    assert bearer(api, body["access"]).get("/api/v1/auth/me/").status_code == 401
    assert ImpersonationSession.objects.get().end_reason == "ended_by_admin"


def test_impersonatable_people_list(world, auth_as):
    rows = auth_as(world.u["admin"]).get("/api/v1/impersonate/people/?q=fatima").json()
    assert [r["email"] for r in rows] == ["review@nbte.gov.ng"]
    everyone = auth_as(world.u["admin"]).get("/api/v1/impersonate/people/").json()
    assert all(r["role"] != "superadmin" for r in everyone)
    assert auth_as(world.u["desk"]).get("/api/v1/impersonate/people/").status_code == 403
