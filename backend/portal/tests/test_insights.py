import io

import openpyxl
import pytest

pytestmark = pytest.mark.django_db


def test_dashboard_counts_scoped(world, auth_as):
    world.draft(title="Mine")
    world.draft(title="Theirs", institution=world.other, institution_name=world.other.name)
    admin = auth_as(world.u["admin"]).get("/api/v1/dashboard/").json()
    assert admin["projects"]["total"] == 2 and admin["projects"]["by_status"]["draft"] == 2
    assert {"by_zone", "by_category", "review_backlog", "overdue_reviews", "enquiries"} <= set(admin)
    mine = auth_as(world.u["inst"]).get("/api/v1/dashboard/").json()
    assert mine["projects"]["total"] == 1


def test_search_scoped(world, auth_as):
    world.draft(title="Solar Kiln")
    world.draft(title="Solar Dryer", institution=world.other, institution_name=world.other.name)
    hits = auth_as(world.u["inst"]).get("/api/v1/search/?q=solar").json()["results"]
    assert [h["title"] for h in hits if h["type"] == "project"] == ["Solar Kiln"]
    assert auth_as(world.u["admin"]).get("/api/v1/search/?q=so").json()["results"] == []  # 3+ chars
    admin_hits = auth_as(world.u["admin"]).get("/api/v1/search/?q=solar").json()["results"]
    assert len([h for h in admin_hits if h["type"] == "project"]) == 2


def test_export_list_xlsx_scoped(world, auth_as):
    world.draft(title="Mine")
    world.draft(title="Theirs", institution=world.other, institution_name=world.other.name)
    r = auth_as(world.u["inst"]).get("/api/v1/export/projects.xlsx")
    assert r.status_code == 200
    ws = openpyxl.load_workbook(io.BytesIO(r.content)).active
    titles = [row[2] for row in ws.iter_rows(min_row=2, values_only=True)]
    assert titles == ["Mine"]
    assert auth_as(world.u["inst"]).get("/api/v1/export/users.xlsx").status_code == 403
