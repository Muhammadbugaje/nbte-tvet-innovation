"""Account centre: preferences, signed-in devices, download-my-data, deletion requests."""
import json

import pytest
from django.core import mail

pytestmark = pytest.mark.django_db

LOGIN = "/api/v1/auth/login/"


def _login(api, email, password="Passw0rd!x", ua="Mozilla/5.0 (Macintosh) Chrome/120 Safari/537"):
    r = api.post(LOGIN, {"email": email, "password": password}, format="json", HTTP_USER_AGENT=ua)
    assert r.status_code == 200, r.content
    return r.json()


def _bearer(api, tokens):
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return api


# ---------------------------------------------------------------- preferences
def test_preferences_have_defaults_and_validate(make_user, auth_as):
    api = auth_as(make_user("ir_officer"))
    r = api.get("/api/v1/auth/me/preferences/")
    assert r.status_code == 200
    prefs = r.json()
    assert prefs["theme"] == "system" and prefs["density"] == "comfortable"
    assert prefs["notifications"]["email"]["enquiries"] is True

    r = api.patch("/api/v1/auth/me/preferences/",
                  {"theme": "dark", "notifications": {"email": {"enquiries": False}}}, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["theme"] == "dark"
    assert r.json()["notifications"]["email"]["enquiries"] is False
    assert r.json()["notifications"]["email"]["projects"] is True  # untouched keys keep their value

    assert api.patch("/api/v1/auth/me/preferences/", {"theme": "neon"}, format="json").status_code == 400
    assert api.patch("/api/v1/auth/me/preferences/", {"bogus": 1}, format="json").status_code == 400


def test_preferences_are_in_me(make_user, auth_as):
    api = auth_as(make_user("ir_officer"))
    api.patch("/api/v1/auth/me/preferences/", {"density": "compact"}, format="json")
    assert api.get("/api/v1/auth/me/").json()["preferences"]["density"] == "compact"


def test_email_opt_out_is_respected(make_user):
    from portal import services
    keen = make_user("ir_officer", email="keen@x.ng")
    quiet = make_user("ir_officer", email="quiet@x.ng")
    quiet.preferences = {"notifications": {"email": {"enquiries": False}}}
    quiet.save()
    mail.outbox.clear()
    services.notify("ir_officer", "New industry enquiry", "ENQ-1 from Acme", category="enquiries")
    to = [addr for m in mail.outbox for addr in m.to + m.bcc]
    assert "keen@x.ng" in to and "quiet@x.ng" not in to
    assert keen  # in-app notice still created for everyone
    from portal.models import Notification
    assert Notification.objects.filter(title="New industry enquiry").exists()


def test_system_wide_email_switch(make_user):
    from core import config
    from portal import services
    make_user("ir_officer", email="keen@x.ng")
    config.set_value("notifications.email_enabled", False)
    mail.outbox.clear()
    services.notify("ir_officer", "New industry enquiry", "ENQ-1", category="enquiries")
    assert mail.outbox == []


# ---------------------------------------------------------------- devices
def test_login_records_a_device_and_lists_it(api, make_user):
    make_user("ir_officer", email="ir@x.ng")
    tokens = _login(api, "ir@x.ng")
    r = _bearer(api, tokens).get("/api/v1/auth/sessions/")
    assert r.status_code == 200
    rows = r.json()["results"]
    assert len(rows) == 1
    assert rows[0]["current"] is True and rows[0]["device"] == "Chrome on macOS"


def test_revoking_a_device_signs_it_out(api, make_user):
    from rest_framework.test import APIClient
    make_user("ir_officer", email="ir@x.ng")
    phone = _login(APIClient(), "ir@x.ng", ua="Mozilla/5.0 (iPhone) Safari/604")
    laptop = _login(api, "ir@x.ng")
    _bearer(api, laptop)
    rows = api.get("/api/v1/auth/sessions/").json()["results"]
    phone_row = next(r for r in rows if not r["current"])
    assert phone_row["device"] == "Safari on iPhone"
    assert api.post(f"/api/v1/auth/sessions/{phone_row['id']}/revoke/").status_code == 200

    other = APIClient()
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {phone['access']}")
    r = other.get("/api/v1/auth/me/")
    assert r.status_code == 401 and r.json()["code"] == "session_revoked"
    r = APIClient().post("/api/v1/auth/refresh/", {"refresh": phone["refresh"]}, format="json")
    assert r.status_code == 401
    # the laptop is unaffected
    assert api.get("/api/v1/auth/me/").status_code == 200


def test_revoke_others_keeps_current_and_refresh_keeps_device(api, make_user):
    from rest_framework.test import APIClient
    make_user("ir_officer", email="ir@x.ng")
    _login(APIClient(), "ir@x.ng")
    _login(APIClient(), "ir@x.ng")
    me = _login(api, "ir@x.ng")
    _bearer(api, me)
    r = api.post("/api/v1/auth/sessions/revoke-others/")
    assert r.status_code == 200 and r.json()["revoked"] == 2
    rotated = APIClient().post("/api/v1/auth/refresh/", {"refresh": me["refresh"]}, format="json")
    assert rotated.status_code == 200
    _bearer(api, rotated.json())
    rows = api.get("/api/v1/auth/sessions/").json()["results"]
    assert len(rows) == 1 and rows[0]["current"] is True


def test_cannot_revoke_someone_elses_device(api, make_user):
    from rest_framework.test import APIClient
    make_user("ir_officer", email="a@x.ng")
    make_user("ir_officer", email="b@x.ng")
    a = _login(APIClient(), "a@x.ng")
    b = _login(api, "b@x.ng")
    client_a = _bearer(APIClient(), a)
    a_row = client_a.get("/api/v1/auth/sessions/").json()["results"][0]
    assert _bearer(api, b).post(f"/api/v1/auth/sessions/{a_row['id']}/revoke/").status_code == 404


def test_logout_ends_the_device(api, make_user):
    make_user("ir_officer", email="ir@x.ng")
    tokens = _login(api, "ir@x.ng")
    _bearer(api, tokens).post("/api/v1/auth/logout/", {"refresh": tokens["refresh"]}, format="json")
    from accounts.models import UserSession
    assert UserSession.objects.get().revoked_at is not None


# ---------------------------------------------------------------- my data
def test_download_my_data_holds_only_my_records(make_user, auth_as, world):
    partner = world.u["partner"]
    api = auth_as(partner)
    r = api.get("/api/v1/auth/me/export/")
    assert r.status_code == 200
    assert "attachment" in r["Content-Disposition"]
    data = json.loads(b"".join(r.streaming_content) if r.streaming else r.content)
    assert data["profile"]["email"] == partner.email
    dumped = json.dumps(data)
    assert '"password":' not in dumped and "md5$" not in dumped and "pbkdf2" not in dumped
    assert set(data) >= {"profile", "preferences", "devices", "notifications", "enquiries", "audit"}
    assert all(e["email"] == partner.email or e.get("partner_id") == partner.pk for e in data["enquiries"])


# ---------------------------------------------------------------- deletion
def test_deletion_request_flow(make_user, auth_as):
    from rest_framework.test import APIClient

    from accounts.models import User
    admin = make_user("superadmin")
    partner = make_user("industry_partner", email="p@x.ng", phone="0803", organisation="Acme")
    me = auth_as(partner)
    r = me.post("/api/v1/auth/me/deletion-request/", {"reason": "Leaving"}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["status"] == "pending"
    assert me.post("/api/v1/auth/me/deletion-request/", {}, format="json").status_code == 400  # one open at a time
    assert me.get("/api/v1/auth/me/deletion-request/").json()["status"] == "pending"

    boss = APIClient()
    from rest_framework_simplejwt.tokens import RefreshToken
    boss.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(admin).access_token}")
    listing = boss.get("/api/v1/auth/deletion-requests/").json()["results"]
    assert len(listing) == 1
    rid = listing[0]["id"]
    assert me.post(f"/api/v1/auth/deletion-requests/{rid}/decide/", {"decision": "approve"},
                   format="json").status_code == 403
    r = boss.post(f"/api/v1/auth/deletion-requests/{rid}/decide/", {"decision": "approve", "note": "ok"},
                  format="json")
    assert r.status_code == 200, r.content
    partner = User.objects.get(pk=partner.pk)
    assert partner.status == "inactive" and partner.phone == "" and partner.preferences == {}


def test_withdraw_and_superadmin_cannot_request(make_user, auth_as):
    api = auth_as(make_user("ir_officer"))
    api.post("/api/v1/auth/me/deletion-request/", {"reason": "x"}, format="json")
    assert api.delete("/api/v1/auth/me/deletion-request/").status_code == 200
    assert api.get("/api/v1/auth/me/deletion-request/").json()["status"] == "withdrawn"
    boss = auth_as(make_user("superadmin"))
    assert boss.post("/api/v1/auth/me/deletion-request/", {}, format="json").status_code == 400


def test_update_my_profile_only_safe_fields(make_user, auth_as):
    user = make_user("industry_partner", email="p@x.ng", organisation="Acme")
    api = auth_as(user)
    r = api.patch("/api/v1/auth/me/", {"full_name": "Ada Obi", "phone": "0803 000 0000", "role": "superadmin",
                                       "email": "evil@x.ng"}, format="json")
    assert r.status_code == 200, r.content
    user.refresh_from_db()
    assert user.full_name == "Ada Obi" and user.phone == "0803 000 0000"
    assert user.role == "industry_partner" and user.email == "p@x.ng"
    assert api.patch("/api/v1/auth/me/", {"full_name": "  "}, format="json").status_code == 400
