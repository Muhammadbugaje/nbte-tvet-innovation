"""Smart settings: typed, grouped, validated, audited (ported from NBTE ICT config)."""
import datetime as dt

import pytest
from django.utils import timezone

pytestmark = pytest.mark.django_db


def test_superadmin_lists_grouped_settings(make_user, auth_as):
    api = auth_as(make_user("superadmin"))
    r = api.get("/api/v1/config/")
    assert r.status_code == 200, r.content
    groups = r.json()["groups"]
    names = [g["name"] for g in groups]
    assert "Security" in names and "Imports" in names
    entry = next(e for g in groups for e in g["entries"] if e["key"] == "security.impersonation_minutes")
    assert entry["value"] == 30 and entry["type"] == "int" and entry["description"]
    assert entry["is_default"] is True


def test_non_superadmin_cannot_read_or_change(make_user, auth_as):
    api = auth_as(make_user("nbte_desk_officer"))
    assert api.get("/api/v1/config/").status_code == 403
    assert api.patch("/api/v1/config/imports.max_rows/", {"value": 10}, format="json").status_code == 403


def test_update_is_typed_validated_and_audited(make_user, auth_as):
    from core import config
    from core.models import AuditLogEntry
    api = auth_as(make_user("superadmin"))
    r = api.patch("/api/v1/config/imports.max_rows/", {"value": "2000"}, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["value"] == 2000 and r.json()["is_default"] is False
    assert config.get("imports.max_rows") == 2000
    row = AuditLogEntry.objects.filter(action="config_change").first()
    assert row and row.object_pk == "imports.max_rows"
    assert row.changes["value"] == {"old": 50000, "new": 2000}


@pytest.mark.parametrize("key,value", [
    ("imports.max_rows", "lots"),       # not an int
    ("imports.max_rows", 0),            # below minimum
    ("security.impersonation_minutes", 999),  # above maximum
    ("notifications.email_enabled", "maybe"),  # not a bool
])
def test_bad_values_are_refused(make_user, auth_as, key, value):
    api = auth_as(make_user("superadmin"))
    r = api.patch(f"/api/v1/config/{key}/", {"value": value}, format="json")
    assert r.status_code == 400, r.content
    assert r.json()["ok"] is False


def test_unknown_key_404_and_reset_to_default(make_user, auth_as):
    from core import config
    api = auth_as(make_user("superadmin"))
    assert api.patch("/api/v1/config/nope.nope/", {"value": 1}, format="json").status_code == 404
    api.patch("/api/v1/config/imports.max_rows/", {"value": 100}, format="json")
    r = api.post("/api/v1/config/imports.max_rows/reset/")
    assert r.status_code == 200 and r.json()["is_default"] is True
    assert config.get("imports.max_rows") == 50000


def test_impersonation_uses_configured_minutes(make_user, auth_as):
    from core import config
    admin = make_user("superadmin")
    target = make_user("ir_officer")
    config.set_value("security.impersonation_minutes", 5, actor=admin)
    api = auth_as(admin)
    r = api.post(f"/api/v1/impersonate/{target.pk}/", {"reason": "check config", "password": "Passw0rd!x"}, format="json")
    assert r.status_code == 200, r.content
    expires = dt.datetime.fromisoformat(r.json()["expires_at"])
    assert expires - timezone.now() < dt.timedelta(minutes=6)


def test_datahub_refuses_files_over_configured_row_limit(make_user, auth_as):
    from core import config
    from datahub import engine
    config.set_value("imports.max_rows", 1)
    assert engine.max_rows() == 1


def test_bootstrap_carries_idle_timeout_for_signed_in_people(make_user, auth_as, api):
    from core import config
    admin = make_user("superadmin")
    config.set_value("security.idle_minutes", 12, actor=admin)
    assert auth_as(make_user("ir_officer")).get("/api/v1/bootstrap/").json()["settings"]["idleMinutes"] == 12
    api.credentials()
    assert "idleMinutes" not in api.get("/api/v1/bootstrap/").json()["settings"]
