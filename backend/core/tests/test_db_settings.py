"""DATABASE_URL + DB_SCHEMA: Django's tables live in their own Postgres schema,
away from the Supabase `public` schema that PostgREST exposes to the anon key."""
import json
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]


def _db_settings(**env):
    code = ("import json, django; from django.conf import settings; django.setup(); "
            "print(json.dumps(settings.DATABASES['default'], default=str))")
    full = {**os.environ, "DJANGO_SETTINGS_MODULE": "nbte.settings", **env}
    full.pop("DB_SCHEMA", None) if "DB_SCHEMA" not in env else None
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=full,
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout.strip().splitlines()[-1])


PG = "postgres://u:p@db.example.com:5432/postgres"


def test_db_schema_sets_search_path_on_postgres():
    db = _db_settings(DATABASE_URL=PG, DB_SCHEMA="django")
    assert db["OPTIONS"]["options"] == "-c search_path=django"


def test_no_schema_leaves_postgres_options_alone():
    db = _db_settings(DATABASE_URL=PG)
    assert "options" not in db.get("OPTIONS", {})


def test_invalid_schema_name_is_refused():
    try:
        _db_settings(DATABASE_URL=PG, DB_SCHEMA="django; drop table x")
    except subprocess.CalledProcessError as e:
        assert "DB_SCHEMA" in e.stderr
    else:
        raise AssertionError("an unsafe schema name was accepted")
