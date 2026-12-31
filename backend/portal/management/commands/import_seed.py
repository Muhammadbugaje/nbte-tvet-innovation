"""Load ``supabase/seed/portal-seed.json`` (the MVP store export) into Django.

Idempotent: every row is an upsert on its TEXT id, so it can be re-run to
refresh demo data. Plain-text demo passwords are hashed on the way in.

    python manage.py import_seed [path] [--skip-users]
"""
import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.dateparse import parse_datetime

from accounts.models import SUPERADMIN, User
from portal.models import (Activity, Category, Enquiry, Institution, Notification, PortalSettings, Project,
                           ProjectDocument, RequestType, Review, RolePermission, Rule)

DT_FIELDS = {"created_at", "updated_at", "assigned_at", "review_due_at", "hold_due_at", "published_at",
             "submitted_at", "routed_at", "response_due_at", "due_at"}


def _clean(row, allowed, rename=None):
    out = {}
    for key, value in row.items():
        key = (rename or {}).get(key, key)
        if key not in allowed:
            continue
        if key in DT_FIELDS and isinstance(value, str):
            value = parse_datetime(value) if "T" in value else parse_datetime(value + "T00:00:00Z")
        if value is None and key not in DT_FIELDS:
            continue
        out[key] = value
    return out


def _fields(model):
    return {f.attname for f in model._meta.concrete_fields} | {f.name for f in model._meta.concrete_fields}


class Command(BaseCommand):
    help = "Import the MVP seed JSON (idempotent upsert)."

    def add_arguments(self, parser):
        parser.add_argument("path", nargs="?", default=str(settings.REPO_DIR / "supabase/seed/portal-seed.json"))
        parser.add_argument("--skip-users", action="store_true")

    @transaction.atomic
    def handle(self, path, skip_users=False, **opts):
        data = json.loads(Path(path).read_text())

        for row in data.get("institutions", []):
            Institution.objects.update_or_create(id=row["id"], defaults=_clean(row, _fields(Institution)) )

        if not skip_users:
            for row in data.get("users", []):
                defaults = _clean(row, _fields(User) - {"password", "id"}, {"institution_id": "institution_id"})
                user, _ = User.objects.update_or_create(id=row["id"], defaults=defaults)
                if row.get("password"):
                    user.set_password(row["password"])
                user.is_staff = user.is_superuser = user.role == SUPERADMIN
                user.save()

        for row in data.get("categories", []):
            Category.objects.update_or_create(id=row["id"], defaults=_clean(row, _fields(Category)))

        p_fields = _fields(Project) - {"photo"}
        for row in data.get("projects", []):
            defaults = _clean(row, p_fields, {"photo_url": "photo_url_external",
                                              "assigned_reviewer_id": "assigned_reviewer_id"})
            if defaults.get("assigned_reviewer_id") and not User.objects.filter(pk=defaults["assigned_reviewer_id"]).exists():
                defaults.pop("assigned_reviewer_id")
            project, _ = Project.objects.update_or_create(id=row["id"], defaults=defaults)
            project.document_files.filter(file="").delete()
            for doc in row.get("documents") or []:
                ProjectDocument.objects.create(project=project, name=doc.get("name", "document"),
                                               size=int(doc.get("size") or 0), content_type=doc.get("type", ""))

        for row in data.get("reviews", []):
            defaults = _clean(row, _fields(Review), {"reviewer": "reviewer_name"})
            Review.objects.update_or_create(id=row["id"], defaults=defaults)

        for row in data.get("enquiries", []):
            defaults = _clean(row, _fields(Enquiry), {"routed_to_id": "routed_to_institution_id"})
            Enquiry.objects.update_or_create(id=row["id"], defaults=defaults)

        for row in data.get("notifications", []):
            Notification.objects.update_or_create(id=row["id"], defaults=_clean(row, _fields(Notification)))
        for row in data.get("activity", []):
            Activity.objects.update_or_create(id=row["id"], defaults=_clean(row, _fields(Activity)))
        for row in data.get("requestTypes", []):
            RequestType.objects.update_or_create(id=row["id"], defaults=_clean(row, _fields(RequestType)))
        for row in data.get("rules", []):
            Rule.objects.update_or_create(id=row["id"], defaults=_clean(row, _fields(Rule)))

        for role, modules in (data.get("permissions") or {}).items():
            for module, actions in modules.items():
                RolePermission.objects.update_or_create(role=role, module=module, defaults={"actions": actions})

        if data.get("settings"):
            s = PortalSettings.load()
            s.data = {**s.data, **data["settings"]}
            s.save()

        self.stdout.write(self.style.SUCCESS(
            f"Imported {Institution.objects.count()} institutions, {Project.objects.count()} projects, "
            f"{User.objects.count()} users, {Enquiry.objects.count()} enquiries."))
