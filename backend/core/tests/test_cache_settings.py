"""Rate limits must be shared by every gunicorn worker: production uses a
shared (database) cache, not a per-process memory cache."""
import json
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]


def _cache(**env):
    code = ("import json, django; from django.conf import settings; django.setup(); "
            "print(json.dumps(settings.CACHES['default']))")
    full = {**os.environ, "DJANGO_SETTINGS_MODULE": "nbte.settings", "SECRET_KEY": "x" * 50, **env}
    for k in ("CACHE_BACKEND", "DEBUG"):
        if k not in env:
            full.pop(k, None)
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=full, capture_output=True, text=True, check=True)
    return json.loads(out.stdout.strip().splitlines()[-1])


def test_production_defaults_to_shared_database_cache():
    c = _cache(DEBUG="false", ALLOWED_HOSTS="api.example.com")
    assert c["BACKEND"] == "django.core.cache.backends.db.DatabaseCache"
    assert c["LOCATION"] == "nbte_cache"


def test_debug_keeps_memory_cache():
    assert _cache(DEBUG="true")["BACKEND"].endswith("LocMemCache")


def test_cache_backend_can_be_chosen_explicitly():
    assert _cache(DEBUG="false", ALLOWED_HOSTS="a.example.com", CACHE_BACKEND="locmem")["BACKEND"].endswith("LocMemCache")
    assert _cache(DEBUG="true", CACHE_BACKEND="db")["BACKEND"].endswith("DatabaseCache")


def test_migrate_creates_the_cache_table(db):
    from django.db import connection
    assert "nbte_cache" in connection.introspection.table_names()
