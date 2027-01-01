"""User administration: stats, bulk actions, reset password, sign out
everywhere, activity, export (formula-safe) and the import wizard."""
import csv
import io

import pytest

from accounts.models import User, UserSession
from core.models import AuditLogEntry

pytestmark = pytest.mark.django_db


def test_stats(world, auth_as):
    body = auth_as(world.u["admin"]).get("/api/v1/users/stats/").json()
    assert body["total"] == User.objects.count()
    assert body["active"] + body["inactive"] == body["total"]
    assert body["by_role"]["review_committee"] == 2
    assert "never_signed_in" in body and "new_30d" in body


def test_stats_and_admin_actions_are_superadmin_only(world, auth_as):
    c = auth_as(world.u["desk"])
    assert c.get("/api/v1/users/stats/").status_code == 403
    assert c.post("/api/v1/users/bulk/", {"action": "deactivate", "ids": [world.u["ir"].id]}, format="json").status_code == 403
    assert c.post(f"/api/v1/users/{world.u['ir'].id}/reset-password/", {"mode": "generate"}, format="json").status_code == 403


def test_bulk_deactivate_skips_self_and_reports(world, auth_as):
    admin = world.u["admin"]
    ids = [world.u["ir"].id, world.u["ict"].id, admin.id, "nope"]
    r = auth_as(admin).post("/api/v1/users/bulk/", {"action": "deactivate", "ids": ids}, format="json")
    assert r.status_code == 200
    body = r.json()
    assert body["done"] == 2
    reasons = {s["id"]: s["reason"] for s in body["skipped"]}
    assert "yourself" in reasons[admin.id].lower()
    assert "nope" in reasons
    world.u["ir"].refresh_from_db()
    assert world.u["ir"].status == "inactive"
    assert AuditLogEntry.objects.filter(action="user_bulk").exists()


def test_bulk_protects_other_superadmins(world, auth_as, make_user):
    other = make_user("superadmin", email="admin2@nbte.gov.ng")
    body = auth_as(world.u["admin"]).post("/api/v1/users/bulk/", {"action": "delete", "ids": [other.id]}, format="json").json()
    assert body["done"] == 0 and "protected" in body["skipped"][0]["reason"].lower()
    assert User.objects.filter(pk=other.pk).exists()


def test_bulk_rejects_unknown_action_and_too_many(world, auth_as):
    c = auth_as(world.u["admin"])
    assert c.post("/api/v1/users/bulk/", {"action": "explode", "ids": [world.u["ir"].id]}, format="json").status_code == 400
    assert c.post("/api/v1/users/bulk/", {"action": "activate", "ids": [str(i) for i in range(501)]}, format="json").status_code == 400


def test_reset_password_generate_shows_once_and_forces_change(world, auth_as, api):
    target = world.u["ir"]
    UserSession.objects.create(id="s1", user=target, jti="j1")
    r = auth_as(world.u["admin"]).post(f"/api/v1/users/{target.id}/reset-password/", {"mode": "generate"}, format="json")
    assert r.status_code == 200
    temp = r.json()["temporary_password"]
    assert len(temp) == 14 and temp.count("-") == 2
    target.refresh_from_db()
    assert target.check_password(temp) and target.must_change_password
    assert UserSession.objects.get(id="s1").revoked_at is not None
    login = api.post("/api/v1/auth/login/", {"email": target.email, "password": temp}, format="json").json()
    assert login["user"]["must_change_password"] is True


def test_reset_password_set_validates(world, auth_as):
    c = auth_as(world.u["admin"])
    assert c.post(f"/api/v1/users/{world.u['ir'].id}/reset-password/", {"mode": "set", "password": "short"}, format="json").status_code == 400
    ok = c.post(f"/api/v1/users/{world.u['ir'].id}/reset-password/", {"mode": "set", "password": "Strong-Pass-2026"}, format="json")
    assert ok.status_code == 200 and "temporary_password" not in ok.json()


def test_password_change_clears_must_change(world, auth_as):
    u = world.u["ir"]
    u.must_change_password = True
    u.save()
    r = auth_as(u).post("/api/v1/auth/password/change/", {"current": "Passw0rd!x", "new": "Another-Pass-77"}, format="json")
    assert r.status_code == 200, r.content
    u.refresh_from_db()
    assert not u.must_change_password


def test_sign_out_everywhere_and_sessions(world, auth_as):
    target = world.u["ir"]
    UserSession.objects.create(id="s1", user=target, jti="j1", device="Chrome on Mac")
    c = auth_as(world.u["admin"])
    rows = c.get(f"/api/v1/users/{target.id}/sessions/").json()
    assert rows[0]["device"] == "Chrome on Mac"
    assert c.post(f"/api/v1/users/{target.id}/sign-out/").json()["revoked"] == 1
    assert UserSession.objects.get(id="s1").revoked_at is not None


def test_activity_lists_rows_by_and_about_the_user(world, auth_as):
    target = world.u["ir"]
    c = auth_as(world.u["admin"])
    c.post("/api/v1/users/bulk/", {"action": "deactivate", "ids": [target.id]}, format="json")
    rows = c.get(f"/api/v1/users/{target.id}/activity/").json()
    assert rows and all("action" in r and "created_at" in r for r in rows)


def test_export_csv_neutralises_formulas(world, auth_as):
    world.u["ir"].full_name = "=HYPERLINK(\"http://evil\")"
    world.u["ir"].save()
    r = auth_as(world.u["admin"]).get("/api/v1/users/export/?as=csv")
    assert r.status_code == 200 and r["Content-Type"].startswith("text/csv")
    assert r["Cache-Control"] == "no-store"
    text = r.content.decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text)))
    names = [row["full_name"] for row in rows]
    assert "'=HYPERLINK(\"http://evil\")" in names
    assert "password" not in rows[0]


def test_export_filters_and_xlsx(world, auth_as):
    r = auth_as(world.u["admin"]).get("/api/v1/users/export/?as=csv&role=review_committee")
    rows = list(csv.DictReader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert len(rows) == 2
    x = auth_as(world.u["admin"]).get("/api/v1/users/export/?as=xlsx")
    assert x.status_code == 200 and x.content[:2] == b"PK"


def _csv(rows):
    out = io.StringIO()
    w = csv.writer(out)
    for row in rows:
        w.writerow(row)
    f = io.BytesIO(out.getvalue().encode())
    f.name = "people.csv"
    return f


def test_import_preview_then_commit(world, auth_as):
    c = auth_as(world.u["admin"])
    f = _csv([
        ["email", "full_name", "role", "institution_id", "status"],
        ["new.person@nbte.gov.ng", "New Person", "ir_officer", "", "active"],
        ["ir@nbte.gov.ng", "Renamed IR", "ir_officer", "", "active"],
        ["bad-email", "Bad", "ir_officer", "", ""],
        ["x@nbte.gov.ng", "Wrong role", "wizard", "", ""],
    ])
    r = c.post("/api/v1/users/import/preview/", {"file": f}, format="multipart")
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["counts"] == {"create": 1, "update": 1, "error": 2, "total": 4}
    errs = [row for row in body["rows"] if row["errors"]]
    assert any("role" in " ".join(row["errors"]).lower() for row in errs)
    assert not User.objects.filter(email="new.person@nbte.gov.ng").exists()

    done = c.post("/api/v1/users/import/commit/", {"token": body["token"], "skip_errors": True}, format="json").json()
    assert done["created"] == 1 and done["updated"] == 1 and done["skipped"] == 2
    assert done["credentials"][0]["email"] == "new.person@nbte.gov.ng"
    created = User.objects.get(email="new.person@nbte.gov.ng")
    assert created.must_change_password
    assert User.objects.get(email="ir@nbte.gov.ng").full_name == "Renamed IR"
    # the token is single use
    again = c.post("/api/v1/users/import/commit/", {"token": body["token"]}, format="json")
    assert again.status_code == 400


def test_import_refuses_commit_with_errors_unless_skipping(world, auth_as):
    c = auth_as(world.u["admin"])
    f = _csv([["email", "full_name", "role"], ["bad", "Bad", "ir_officer"]])
    token = c.post("/api/v1/users/import/preview/", {"file": f}, format="multipart").json()["token"]
    assert c.post("/api/v1/users/import/commit/", {"token": token}, format="json").status_code == 400


def test_import_rejects_unknown_columns_and_wrong_type(world, auth_as):
    c = auth_as(world.u["admin"])
    f = _csv([["email", "full_name", "role", "password"], ["a@b.ng", "A", "ir_officer", "x"]])
    r = c.post("/api/v1/users/import/preview/", {"file": f}, format="multipart")
    assert r.status_code == 400 and "password" in r.json()["error"]
    exe = io.BytesIO(b"MZ\x90\x00 not a sheet")
    exe.name = "people.exe"
    assert c.post("/api/v1/users/import/preview/", {"file": exe}, format="multipart").status_code == 400


def test_import_template_download(world, auth_as):
    r = auth_as(world.u["admin"]).get("/api/v1/users/import/template/")
    assert r.status_code == 200 and r.content[:2] == b"PK"


def test_admin_can_create_with_forced_password_change(world, auth_as):
    r = auth_as(world.u["admin"]).post("/api/v1/users/", {
        "email": "fresh@nbte.gov.ng", "full_name": "Fresh", "role": "ir_officer",
        "password": "Temp-Pass-2026", "must_change_password": True}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["must_change_password"] is True


def test_imported_temp_passwords_use_fast_hash_then_upgrade_at_sign_in(world, auth_as, api):
    # A 2,000-row import must not spend ~1s of PBKDF2 per person; temporary
    # passwords are random (~70 bits) and must be changed, so a lighter hash
    # is used and Django re-hashes at full strength on first sign-in.
    c = auth_as(world.u["admin"])
    f = _csv([["email", "full_name", "role"], ["fast.hash@nbte.gov.ng", "Fast Hash", "ir_officer"]])
    token = c.post("/api/v1/users/import/preview/", {"file": f}, format="multipart").json()["token"]
    done = c.post("/api/v1/users/import/commit/", {"token": token}, format="json").json()
    user = User.objects.get(email="fast.hash@nbte.gov.ng")
    assert user.password.startswith("pbkdf2_sha256_temp$")
    temp = done["credentials"][0]["temporary_password"]
    r = api.post("/api/v1/auth/login/", {"email": "fast.hash@nbte.gov.ng", "password": temp}, format="json")
    assert r.status_code == 200, r.content
    user.refresh_from_db()
    from django.contrib.auth.hashers import get_hasher
    assert user.password.startswith(get_hasher("default").algorithm + "$")  # upgraded to the preferred hasher
