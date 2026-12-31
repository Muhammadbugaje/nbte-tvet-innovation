import json

import pytest
from django.conf import settings
from django.core.management import call_command

from accounts.models import User
from portal.models import (Category, Enquiry, Institution, Project, PortalSettings, RequestType, Review,
                           RolePermission, Rule)

pytestmark = pytest.mark.django_db
SEED = settings.REPO_DIR / "supabase" / "seed" / "portal-seed.json"


def test_import_seed_counts_match_and_is_idempotent():
    counts = json.loads(SEED.read_text())["counts"]
    call_command("import_seed", str(SEED))
    call_command("import_seed", str(SEED))  # re-run must not duplicate
    assert Institution.objects.count() == counts["institutions"]
    assert Project.objects.count() == counts["projects"]
    assert Project.objects.filter(status="published").count() == counts["published"]
    assert User.objects.count() == counts["users"]
    assert Review.objects.count() == counts["reviews"]
    assert Enquiry.objects.count() == counts["enquiries"]
    assert RequestType.objects.count() == counts["requestTypes"]
    assert Category.objects.count() == counts["categories"]
    assert Rule.objects.count() == counts["rules"]
    assert RolePermission.objects.filter(role="superadmin").exists()
    assert PortalSettings.current()["portalName"]


def test_seeded_passwords_are_hashed_and_work():
    call_command("import_seed", str(SEED))
    admin = User.objects.get(email="admin@nbte.gov.ng")
    assert admin.password != "admin123"
    assert admin.check_password("admin123")
    assert admin.is_staff and admin.is_superuser


def test_seeded_project_photo_kept():
    call_command("import_seed", str(SEED))
    p = Project.objects.get(id="proj-001")
    assert p.photo_url == "/img/projects/solar-water.jpg"
    assert p.institution_id == "inst-fpb"
