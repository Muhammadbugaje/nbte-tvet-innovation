import io

import openpyxl
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from datahub.engine import export_workbook, import_workbook
from portal.models import Category, Institution

pytestmark = pytest.mark.django_db


def _wb(data):
    return openpyxl.load_workbook(io.BytesIO(data))


def test_export_has_readme_meta_and_sheets(world):
    data = export_workbook(["institutions", "categories"])
    wb = _wb(data)
    assert wb.sheetnames[0] == "README"
    assert "Institutions" in wb.sheetnames and "Categories" in wb.sheetnames
    assert wb["__meta"].sheet_state == "hidden"
    ws = wb["Institutions"]
    headers = [c.value for c in ws[1]]
    assert headers[0] == "id" and "code" in headers
    assert ws.max_row == 1 + Institution.objects.count()


def test_round_trip_is_all_unchanged(world):
    data = export_workbook(["institutions", "categories", "projects"])
    report = import_workbook(io.BytesIO(data), dry_run=False)
    assert report["errors"] == 0
    inst = report["sheets"]["institutions"]
    assert inst["new"] == 0 and inst["changed"] == 0 and inst["unchanged"] == Institution.objects.count()


def test_export_neutralises_formulas(world):
    world.inst.name = "=HYPERLINK(\"http://evil\",\"x\")"
    world.inst.save()
    ws = _wb(export_workbook(["institutions"]))["Institutions"]
    col = [c.value for c in ws[1]].index("name")
    names = [r[col] for r in ws.iter_rows(min_row=2, values_only=True)]
    assert any(str(n).startswith("'=") for n in names)
    # …and the neutralised text imports back to the same value
    report = import_workbook(io.BytesIO(export_workbook(["institutions"])), dry_run=False)
    assert report["errors"] == 0
    world.inst.refresh_from_db()
    assert world.inst.name.startswith("=HYPERLINK")


def _edited(world, mutate):
    wb = _wb(export_workbook(["categories"]))
    ws = wb["Categories"]
    mutate(ws)
    out = io.BytesIO()
    wb.save(out)
    out.seek(0)
    return out


def test_preview_counts_new_without_writing(world):
    def add_row(ws):
        headers = [c.value for c in ws[1]]
        row = {h: "" for h in headers}
        row.update({"id": "cat-agr", "code": "AGR", "name": "Agriculture", "active": True})
        ws.append([row[h] for h in headers])
    report = import_workbook(_edited(world, add_row), dry_run=True)
    assert report["sheets"]["categories"]["new"] == 1
    assert not Category.objects.filter(pk="cat-agr").exists()


def test_datahub_import_rolls_back_on_error(world):
    Category.objects.create(id="cat-x", code="X", name="X")

    def bad(ws):
        headers = [c.value for c in ws[1]]
        ws.append([{"id": "cat-new", "code": "NEW", "name": "New", "active": True}.get(h, "") for h in headers])
        ws.append([{"id": "cat-bad", "code": "", "name": "", "active": "maybe"}.get(h, "") for h in headers])
        ws.append([{"id": "cat-f", "code": "F", "name": "=HYPERLINK(\"http://evil\")", "active": True}.get(h, "")
                   for h in headers])
    report = import_workbook(_edited(world, bad), dry_run=False)
    assert report["errors"] >= 2
    msgs = " ".join(e["message"] for e in report["sheets"]["categories"]["error_rows"])
    assert "formula" in msgs.lower()
    assert report["applied"] is False
    assert not Category.objects.filter(pk="cat-new").exists()  # nothing written


def test_api_preview_then_commit(world, auth_as):
    c = auth_as(world.u["admin"])
    assert auth_as(world.u["desk"]).get("/api/v1/datahub/tables/").status_code == 403
    c = auth_as(world.u["admin"])
    tables = c.get("/api/v1/datahub/tables/").json()
    assert any(t["key"] == "projects" for t in tables)
    r = c.get("/api/v1/datahub/export/?tables=institutions,categories")
    assert r.status_code == 200 and r["Content-Type"].startswith("application/vnd.openxmlformats")
    xlsx = b"".join(r.streaming_content) if hasattr(r, "streaming_content") else r.content
    up = SimpleUploadedFile("hub.xlsx", xlsx)
    prev = c.post("/api/v1/datahub/import/preview/", {"file": up}, format="multipart")
    assert prev.status_code == 200, prev.content
    token = prev.json()["token"]
    done = c.post("/api/v1/datahub/import/commit/", {"token": token}, format="json")
    assert done.status_code == 200 and done.json()["applied"] is True
    assert c.post("/api/v1/datahub/import/commit/", {"token": token}, format="json").status_code == 400


# ---------------------------------------------------------------- v2: jobs, backups, previews
from datahub.models import DataHubJob  # noqa: E402


def test_catalogue_has_groups_and_freshness(world, auth_as):
    rows = auth_as(world.u["admin"]).get("/api/v1/datahub/tables/").json()
    users = next(r for r in rows if r["key"] == "users")
    assert users["group"] and users["description"] and "count" in users
    assert "depends_on" in users and "fields" in users


def test_table_preview_masks_sensitive_columns(world, auth_as):
    r = auth_as(world.u["admin"]).get("/api/v1/datahub/tables/users/preview/")
    assert r.status_code == 200
    body = r.json()
    assert "password" not in body["columns"]
    assert len(body["rows"]) <= 5
    assert body["count"] >= 5
    phone_masked = {"phone"} & set(body["masked"])
    assert phone_masked or "phone" not in body["columns"]
    for row in body["rows"]:
        if "phone" in row and row["phone"]:
            assert row["phone"] == "•••• hidden"
    assert auth_as(world.u["admin"]).get("/api/v1/datahub/tables/nope/preview/").status_code == 404


def test_export_records_a_job_and_can_be_downloaded_again(world, auth_as):
    c = auth_as(world.u["admin"])
    r = c.get("/api/v1/datahub/export/?tables=categories")
    assert r.status_code == 200
    job = DataHubJob.objects.get(kind="export")
    assert job.status == "succeeded" and job.tables == ["categories"]
    jobs = c.get("/api/v1/datahub/jobs/").json()
    assert jobs[0]["id"] == job.id and jobs[0]["downloadable"]
    again = c.get(f"/api/v1/datahub/jobs/{job.id}/download/")
    assert again.status_code == 200 and again.content[:2] == b"PK"


def test_csv_export_of_one_table(world, auth_as):
    r = auth_as(world.u["admin"]).get("/api/v1/datahub/export/?tables=categories&as=csv")
    assert r.status_code == 200 and r["Content-Type"].startswith("text/csv")
    assert r.content.decode("utf-8-sig").splitlines()[0].startswith("id,")
    bad = auth_as(world.u["admin"]).get("/api/v1/datahub/export/?tables=categories,institutions&as=csv")
    assert bad.status_code == 400


def test_commit_takes_a_safety_backup_first(world, auth_as):
    c = auth_as(world.u["admin"])
    Category.objects.get_or_create(id="cat-test", defaults={"code": "TST", "name": "Test"})
    data = export_workbook(["categories"])
    wb = _wb(data)
    ws = wb["Categories"]
    ws.cell(row=2, column=[x.value for x in ws[1]].index("name") + 1, value="Renamed by import")
    out = io.BytesIO()
    wb.save(out)
    f = SimpleUploadedFile("hub.xlsx", out.getvalue())
    prev = c.post("/api/v1/datahub/import/preview/", {"file": f}, format="multipart").json()
    assert DataHubJob.objects.filter(kind="import", status="previewed").exists()
    done = c.post("/api/v1/datahub/import/commit/", {"token": prev["token"]}, format="json").json()
    assert done["applied"] and done["backup_job_id"], done["sheets"]["categories"]["error_rows"]
    backup = DataHubJob.objects.get(pk=done["backup_job_id"])
    assert backup.kind == "backup" and backup.status == "succeeded"
    imp = DataHubJob.objects.get(kind="import")
    assert imp.status == "succeeded" and imp.summary["changed"] >= 1


def test_jobs_are_superadmin_only(world, auth_as):
    assert auth_as(world.u["desk"]).get("/api/v1/datahub/jobs/").status_code == 403
