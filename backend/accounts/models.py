"""Portal accounts.

One user table for staff, institution desk officers and industry partners.
Ids are TEXT (``user-001``) so they match the frontend store and the seed.
Sign-in is by e-mail; the role decides what the API lets the user do.
"""
import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils import timezone

from core.storage import uuid_upload_to

SUPERADMIN = "superadmin"
NBTE_DESK = "nbte_desk_officer"
IR_OFFICER = "ir_officer"
REVIEWER = "review_committee"
ICT_PUBLISHER = "ict_publisher"
INSTITUTION = "institution_desk_officer"
INDUSTRY = "industry_partner"

ROLE_CHOICES = [
    (SUPERADMIN, "Super Administrator"),
    (NBTE_DESK, "NBTE Desk Officer"),
    (IR_OFFICER, "IR Officer"),
    (REVIEWER, "Review Committee"),
    (ICT_PUBLISHER, "ICT Publisher"),
    (INSTITUTION, "Institution Desk Officer"),
    (INDUSTRY, "Industry Partner"),
]
ROLES = tuple(r for r, _ in ROLE_CHOICES)
NBTE_STAFF = (SUPERADMIN, NBTE_DESK, IR_OFFICER, REVIEWER, ICT_PUBLISHER)


def new_user_id():
    return f"user-{uuid.uuid4().hex[:12]}"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("E-mail is required.")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("role", SUPERADMIN)
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("full_name", "Super Administrator")
        return self.create_user(email, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    MEDIA_SUBDIR = "users/avatars"
    AUDIT_EXCLUDE_FIELDS = ("password",)
    AUDIT_IGNORE_FIELDS = ("last_login",)

    id = models.CharField(primary_key=True, max_length=40, default=new_user_id, editable=False)
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=160)
    role = models.CharField(max_length=32, choices=ROLE_CHOICES, default=INDUSTRY, db_index=True)
    institution = models.ForeignKey("portal.Institution", null=True, blank=True,
                                    on_delete=models.SET_NULL, related_name="users")
    status = models.CharField(max_length=10, choices=[("active", "Active"), ("inactive", "Inactive")],
                              default="active")
    organisation = models.CharField(max_length=200, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    account_type = models.CharField(max_length=20, blank=True,
                                    choices=[("organisation", "Organisation"), ("personal", "Personal")])
    avatar = models.ImageField(upload_to=uuid_upload_to, blank=True)
    is_staff = models.BooleanField(default=False)  # Django admin access
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["full_name"]

    def __str__(self):
        return f"{self.full_name} <{self.email}>"

    @property
    def is_active(self):
        return self.status == "active"

    @property
    def is_superadmin(self):
        return self.role == SUPERADMIN

    @property
    def is_nbte_staff(self):
        return self.role in NBTE_STAFF
