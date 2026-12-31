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
    preferences = models.JSONField(default=dict, blank=True)
    must_change_password = models.BooleanField(default=False)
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


class UserSession(models.Model):
    """One signed-in device (port of NBTE ICT accounts.UserSession, JWT flavour).

    The refresh token carries ``sid`` = this row's id; ``jti`` is the current
    refresh token's id so revoking can blacklist it. Access tokens carry the
    same ``sid`` and are refused once ``revoked_at`` is set.
    """
    id = models.CharField(primary_key=True, max_length=40)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessions")
    jti = models.CharField(max_length=64, db_index=True)
    device = models.CharField(max_length=80, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)
    ip = models.CharField(max_length=45, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    last_seen_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-last_seen_at"]

    def __str__(self):
        return f"{self.user.email} · {self.device}"


class AccountDeletionRequest(models.Model):
    """A person asks NBTE to close their account (port of NBTE ICT accounts.deletion)."""
    PENDING, APPROVED, DECLINED, WITHDRAWN = "pending", "approved", "declined", "withdrawn"
    STATUS_CHOICES = [(PENDING, "Pending"), (APPROVED, "Approved"), (DECLINED, "Declined"), (WITHDRAWN, "Withdrawn")]
    AUDITED = True

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="deletion_requests")
    reason = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default=PENDING, db_index=True)
    decided_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decision_note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Deletion request · {self.user.email} · {self.status}"
