"""System connection status for superadmins (Settings → System connection).

Reports WHAT the server is connected to and whether it works. It never
returns a secret: no SECRET_KEY, no passwords, no full DATABASE_URL. The
database host is reduced to its provider domain.
"""
import os
import time

from django.conf import settings
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.models import SUPERADMIN
from accounts.permissions import HasRole


def _mask_host(host: str) -> str:
    if not host:
        return "local file"
    parts = host.split(".")
    return "…." + ".".join(parts[-2:]) if len(parts) > 2 else "…"


def _database():
    vendor = connection.vendor  # 'postgresql' | 'sqlite'
    t0 = time.perf_counter()
    ok = True
    try:
        with connection.cursor() as cur:
            cur.execute("SELECT 1")
            cur.fetchone()
    except Exception:  # noqa: BLE001 - report, never raise
        ok = False
    latency = round((time.perf_counter() - t0) * 1000, 1)
    host = settings.DATABASES["default"].get("HOST") or ""
    return {"engine": vendor, "ok": ok, "latency_ms": latency, "provider": _mask_host(str(host))}


def _pending_migrations():
    try:
        executor = MigrationExecutor(connection)
        plan = executor.migration_plan(executor.loader.graph.leaf_nodes())
        return {"pending": len(plan), "names": [f"{m.app_label}.{m.name}" for m, _ in plan][:10]}
    except Exception:  # noqa: BLE001
        return {"pending": -1, "names": []}


def _email():
    backend = settings.EMAIL_BACKEND.rsplit(".", 1)[-1]
    real = "smtp" in settings.EMAIL_BACKEND.lower() and bool(settings.EMAIL_HOST_USER)
    return {"configured": real, "backend": backend, "host": settings.EMAIL_HOST if real else "",
            "from": settings.DEFAULT_FROM_EMAIL}


def _storage():
    from core import config
    allowed = bool(config.get("media.external_uploads", False))
    return {"media_mode": "uploads_allowed" if allowed else "links_only",
            "file_storage": settings.STORAGES["default"]["BACKEND"].rsplit(".", 1)[-1]}


@api_view(["GET"])
@permission_classes([HasRole(SUPERADMIN)])
def status(request):
    return Response({
        "version": (os.environ.get("RENDER_GIT_COMMIT") or os.environ.get("APP_VERSION") or "dev")[:12],
        "debug": bool(settings.DEBUG),
        "database": _database(),
        "migrations": _pending_migrations(),
        "email": _email(),
        "storage": _storage(),
        "cors_origins": list(getattr(settings, "CORS_ALLOWED_ORIGINS", [])),
        "allowed_hosts": [h for h in settings.ALLOWED_HOSTS if h not in ("testserver",)],
        "server_time": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    })
