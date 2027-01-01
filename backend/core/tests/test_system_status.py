"""System connection panel: what the server is connected to, never any secret."""
import json

import pytest

pytestmark = pytest.mark.django_db

URL = "/api/v1/system/status/"


def test_superadmin_sees_connection_summary(make_user, auth_as):
    api = auth_as(make_user("superadmin"))
    r = api.get(URL)
    assert r.status_code == 200, r.content
    d = r.json()
    assert d["database"]["engine"] in {"postgresql", "sqlite"}
    assert d["database"]["ok"] is True
    assert isinstance(d["database"]["latency_ms"], (int, float))
    assert d["migrations"]["pending"] == 0
    assert set(d["email"]) >= {"configured", "backend"}
    assert d["storage"]["media_mode"] in {"links_only", "uploads_allowed"}
    assert isinstance(d["cors_origins"], list)
    assert "version" in d and "debug" in d


def test_status_never_leaks_secrets(make_user, auth_as, settings):
    settings.SECRET_KEY = "s3cret-key-value-that-must-not-appear"
    settings.EMAIL_HOST_PASSWORD = "smtp-password-must-not-appear"
    api = auth_as(make_user("superadmin"))
    body = json.dumps(api.get(URL).json())
    assert "s3cret-key-value" not in body
    assert "smtp-password" not in body
    # database host and name are masked, never a full connection string
    assert "://" not in json.dumps(api.get(URL).json()["database"])


def test_only_superadmin_can_read_status(make_user, auth_as, client):
    assert auth_as(make_user("nbte_desk_officer")).get(URL).status_code == 403
    assert client.get(URL).status_code in (401, 403)
