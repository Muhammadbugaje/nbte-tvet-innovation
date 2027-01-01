import pytest


@pytest.fixture(autouse=True)
def _isolated_media(settings, tmp_path):
    """Every test writes uploads into its own temp folders, never backend/media."""
    settings.MEDIA_ROOT = tmp_path / "media"
    settings.PROTECTED_MEDIA_ROOT = tmp_path / "protected_media"
    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher", "accounts.hashers.TempPBKDF2PasswordHasher"]
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    from django.core.cache import cache
    cache.clear()


@pytest.fixture
def api():
    from rest_framework.test import APIClient
    return APIClient()


@pytest.fixture
def make_user(db):
    from accounts.models import User

    def _make(role="superadmin", email=None, password="Passw0rd!x", **extra):
        email = email or f"{role}-{User.objects.count()}@example.ng"
        extra.setdefault("full_name", role.replace("_", " ").title())
        return User.objects.create_user(email=email, password=password, role=role, **extra)
    return _make


@pytest.fixture
def auth_as(api):
    """Authenticate the APIClient as a user (real JWT)."""
    from rest_framework_simplejwt.tokens import RefreshToken

    def _auth(user):
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
        return api
    return _auth
