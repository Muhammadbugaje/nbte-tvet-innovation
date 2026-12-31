import pytest
from django.core import mail

pytestmark = pytest.mark.django_db

LOGIN = "/api/v1/auth/login/"


def test_login_returns_tokens_and_user(api, make_user):
    make_user("ir_officer", email="ir@nbte.gov.ng", password="Secret123!")
    r = api.post(LOGIN, {"email": "IR@nbte.gov.ng", "password": "Secret123!"}, format="json")
    assert r.status_code == 200, r.content
    body = r.json()
    assert body["access"] and body["refresh"]
    assert body["user"]["role"] == "ir_officer"
    assert "password" not in body["user"]


def test_login_bad_password(api, make_user):
    make_user(email="a@x.ng", password="Secret123!")
    r = api.post(LOGIN, {"email": "a@x.ng", "password": "nope"}, format="json")
    assert r.status_code == 400
    assert "Invalid email or password" in r.json()["error"]


def test_login_rate_limited_after_5_failures(api, make_user):
    make_user(email="a@x.ng", password="Secret123!")
    for _ in range(5):
        api.post(LOGIN, {"email": "a@x.ng", "password": "bad"}, format="json")
    r = api.post(LOGIN, {"email": "a@x.ng", "password": "Secret123!"}, format="json")
    assert r.status_code == 429


def test_inactive_user_refused(api, make_user):
    make_user(email="a@x.ng", password="Secret123!", status="inactive")
    r = api.post(LOGIN, {"email": "a@x.ng", "password": "Secret123!"}, format="json")
    assert r.status_code == 400
    assert "inactive" in r.json()["error"]


def test_me_requires_token_and_returns_profile(api, make_user, auth_as):
    assert api.get("/api/v1/auth/me/").status_code == 401
    u = make_user("ict_publisher")
    r = auth_as(u).get("/api/v1/auth/me/")
    assert r.status_code == 200 and r.json()["id"] == u.id


def test_refresh_and_logout_blacklists(api, make_user):
    make_user(email="a@x.ng", password="Secret123!")
    tokens = api.post(LOGIN, {"email": "a@x.ng", "password": "Secret123!"}, format="json").json()
    r = api.post("/api/v1/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
    assert r.status_code == 200 and r.json()["access"]
    new_refresh = r.json()["refresh"]
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['access']}")
    assert api.post("/api/v1/auth/logout/", {"refresh": new_refresh}, format="json").status_code == 200
    assert api.post("/api/v1/auth/refresh/", {"refresh": new_refresh}, format="json").status_code == 401


REG = "/api/v1/auth/register/"
VALID = {"accountType": "organisation", "organisation": "GreenTech Solutions", "fullName": "Ade Okafor",
         "email": "ade@greentech.ng", "phone": "+234 803", "password": "Str0ngPass!"}


def test_register_industry_partner_logs_in(api):
    r = api.post(REG, VALID, format="json")
    assert r.status_code == 201, r.content
    body = r.json()
    assert body["user"]["role"] == "industry_partner"
    assert body["user"]["organisation"] == "GreenTech Solutions"
    assert body["access"]


def test_register_duplicate_org_rejected(api):
    api.post(REG, VALID, format="json")
    r = api.post(REG, {**VALID, "email": "other@greentech.ng", "organisation": "  greentech solutions "},
                 format="json")
    assert r.status_code == 400
    assert "one user per industry" in r.json()["error"]


def test_register_duplicate_email_rejected(api):
    api.post(REG, VALID, format="json")
    r = api.post(REG, {**VALID, "organisation": "Another Ltd"}, format="json")
    assert r.status_code == 400
    assert "already exists" in r.json()["error"]


def test_register_weak_password_rejected(api):
    r = api.post(REG, {**VALID, "password": "short"}, format="json")
    assert r.status_code == 400


def test_password_change(api, make_user, auth_as):
    u = make_user(email="a@x.ng", password="Secret123!")
    c = auth_as(u)
    r = c.post("/api/v1/auth/password/change/", {"current": "wrong", "new": "N3wSecret!!"}, format="json")
    assert r.status_code == 400
    r = c.post("/api/v1/auth/password/change/", {"current": "Secret123!", "new": "N3wSecret!!"}, format="json")
    assert r.status_code == 200
    u.refresh_from_db()
    assert u.check_password("N3wSecret!!")


def test_password_reset_flow(api, make_user):
    u = make_user(email="a@x.ng", password="Secret123!")
    r = api.post("/api/v1/auth/password/reset/", {"email": "a@x.ng"}, format="json")
    assert r.status_code == 200
    # Unknown e-mail gets the same answer (no account enumeration)
    assert api.post("/api/v1/auth/password/reset/", {"email": "nobody@x.ng"}, format="json").status_code == 200
    assert len(mail.outbox) == 1
    import re
    link = re.search(r"reset-password\?uid=(\S+)&token=(\S+)", mail.outbox[0].body)
    uid, token = link.group(1), link.group(2)
    r = api.post("/api/v1/auth/password/reset/confirm/", {"uid": uid, "token": token, "password": "Brand-New-9"},
                 format="json")
    assert r.status_code == 200, r.content
    u.refresh_from_db()
    assert u.check_password("Brand-New-9")
    # Token is single-use
    r = api.post("/api/v1/auth/password/reset/confirm/", {"uid": uid, "token": token, "password": "Other-Pass-9"},
                 format="json")
    assert r.status_code == 400
