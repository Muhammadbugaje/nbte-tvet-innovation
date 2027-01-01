"""Create the shared cache table (settings.CACHES, LOCATION 'nbte_cache').

Done as a migration so every `manage.py migrate` — Render start, company
server, CI — creates it; no extra deploy step to forget. Idempotent.
"""
from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    call_command("createcachetable", "nbte_cache", database=schema_editor.connection.alias, verbosity=0)


def drop_cache_table(apps, schema_editor):
    qn = schema_editor.quote_name
    schema_editor.execute(f"DROP TABLE IF EXISTS {qn('nbte_cache')}")


class Migration(migrations.Migration):
    dependencies = [("core", "0003_impersonation_v2")]
    operations = [migrations.RunPython(create_cache_table, drop_cache_table)]
