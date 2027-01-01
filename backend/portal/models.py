"""Portal domain models.

They mirror the frontend store records (``src/store/portalStore.ts``) field
for field, with TEXT primary keys, so the API can hand the React app the very
shape it already renders. Structured sub-records that the UI treats as a
whole (review checks/scores, project answers, enquiry messages) are JSON.
Uploaded files are real models (``ProjectDocument``, ``EnquiryAttachment``)
stored through ``core.storage`` under named media sub-folders.
"""
import secrets
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from core.storage import restricted_storage, uuid_upload_to

STATUS_CHOICES = [(s, s.replace("_", " ").title()) for s in (
    "draft", "submitted", "under_review", "hold", "approved", "published", "rejected", "withdrawn")]
SUMMARY_CLEARANCE = [("yes", "Yes"), ("no", "No"), ("pending", "Pending")]
PHOTO_CLEARANCE = [("yes", "Yes"), ("no", "No"), ("pending", "Pending"), ("no_photo", "No photo")]
TONES = [(t, t) for t in ("success", "warning", "info", "primary")]


def _id(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def new_institution_id():
    return _id("inst")


def new_project_id():
    return _id("proj")


def new_review_id():
    return _id("review")


def new_enquiry_id():
    return _id("enq")


def new_category_id():
    return _id("cat")


def new_document_id():
    return _id("doc")


def new_attachment_id():
    return _id("att")


def new_request_type_id():
    return _id("reqtype")


def new_rule_id():
    return _id("rule")


def new_generic_id():
    return uuid.uuid4().hex


def random_slug():
    alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"
    return "p-" + "".join(secrets.choice(alphabet) for _ in range(10))


class Institution(models.Model):
    AUDITED = True
    id = models.CharField(primary_key=True, max_length=40, default=new_institution_id)
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=200)
    state = models.CharField(max_length=60)
    zone = models.CharField(max_length=40)
    category = models.CharField(max_length=80)
    ownership = models.CharField(max_length=20, choices=[(o, o) for o in ("Federal", "State", "Private")])
    status = models.CharField(max_length=40, default="proposed", choices=[(s, s) for s in (
        "proposed", "under_review", "approved", "suspended", "delisted", "approved_for_submission")])
    portal_enabled = models.BooleanField(default=False)
    status_reason = models.TextField(blank=True)
    hub_status = models.CharField(max_length=40, blank=True, default="not participating")
    hub_support = models.TextField(blank=True)
    desk_officer_name = models.CharField(max_length=160, blank=True)
    desk_officer_designation = models.CharField(max_length=160, blank=True)
    desk_officer_email = models.EmailField(blank=True)
    desk_officer_phone = models.CharField(max_length=40, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Category(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_category_id)
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    tone = models.CharField(max_length=20, blank=True)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class Project(models.Model):
    AUDITED = True
    MEDIA_SUBDIR = "projects/photos"

    id = models.CharField(primary_key=True, max_length=40, default=new_project_id)
    project_ref = models.CharField(max_length=40, blank=True, db_index=True)
    institution = models.ForeignKey(Institution, on_delete=models.CASCADE, related_name="projects")
    institution_name = models.CharField(max_length=200)
    title = models.CharField(max_length=300)
    category = models.CharField(max_length=120)
    project_type = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft", db_index=True)
    summary = models.TextField(blank=True)
    summary_clearance = models.CharField(max_length=10, choices=SUMMARY_CLEARANCE, default="pending")
    photo_clearance = models.CharField(max_length=10, choices=PHOTO_CLEARANCE, default="pending")
    has_photo = models.BooleanField(default=False)
    photo = models.ImageField(upload_to=uuid_upload_to, blank=True)
    # Seeded / external photos (e.g. /img/projects/solar-water.jpg) — used when no upload exists.
    photo_url_external = models.CharField(max_length=500, blank=True)
    photo_original_name = models.CharField(max_length=255, blank=True)
    photo_caption = models.CharField(max_length=300, blank=True)
    restrictions = models.TextField(blank=True, default="None")
    declarations = models.JSONField(default=list, blank=True)
    clearance_reference = models.CharField(max_length=120, blank=True)
    authorising_officer = models.CharField(max_length=160, blank=True)
    authorising_designation = models.CharField(max_length=160, blank=True)
    answers = models.JSONField(default=dict, blank=True)
    summary_version = models.PositiveIntegerField(default=1)
    photo_version = models.PositiveIntegerField(default=1)
    caption_version = models.PositiveIntegerField(default=1)
    restrictions_version = models.PositiveIntegerField(default=1)
    approved_snapshot = models.JSONField(null=True, blank=True)
    score = models.IntegerField(null=True, blank=True)
    grade = models.CharField(max_length=2, blank=True)
    assigned_reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                          on_delete=models.SET_NULL, related_name="assigned_projects")
    assigned_reviewer_name = models.CharField(max_length=160, blank=True)
    assigned_at = models.DateTimeField(null=True, blank=True)
    review_due_at = models.DateTimeField(null=True, blank=True)
    hold_note = models.TextField(blank=True)
    action_owner = models.CharField(max_length=160, blank=True)
    hold_due_at = models.DateTimeField(null=True, blank=True)
    public_slug = models.CharField(max_length=40, blank=True, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)
    unpublish_reason = models.TextField(blank=True)
    withdraw_reason = models.TextField(blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name="created_projects")
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.project_ref or self.id} — {self.title}"

    @property
    def photo_url(self):
        if self.photo:
            return self.photo.url
        return self.photo_url_external or ""

    def save(self, *args, **kwargs):
        from core.storage import capture_original_filename
        capture_original_filename(self, "photo", "photo_original_name")
        if not self.photo and not self.photo_url_external:
            self.photo_original_name = ""
        super().save(*args, **kwargs)


class ProjectDocument(models.Model):
    """Supporting documents — private: served only through signed links."""
    AUDITED = True
    MEDIA_SUBDIR = "projects/documents"

    id = models.CharField(primary_key=True, max_length=40, default=new_document_id)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="document_files")
    file = models.FileField(upload_to=uuid_upload_to, storage=restricted_storage, blank=True)
    # A link to a copy the institution hosts itself (Google Drive, Cloudinary …) instead of a file.
    url = models.URLField(max_length=500, blank=True)
    name = models.CharField(max_length=255)
    size = models.PositiveIntegerField(default=0)
    content_type = models.CharField(max_length=120, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return self.name


class Review(models.Model):
    AUDITED = True
    id = models.CharField(primary_key=True, max_length=40, default=new_review_id)
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="reviews")
    project_ref = models.CharField(max_length=40, blank=True)
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews")
    reviewer_name = models.CharField(max_length=160)
    round = models.PositiveIntegerField(default=1)
    checks = models.JSONField(default=dict)
    scores = models.JSONField(default=dict)
    total = models.IntegerField(default=0)
    grade = models.CharField(max_length=2, blank=True)
    decision = models.CharField(max_length=10, choices=[(d, d) for d in ("approved", "hold", "reject")])
    reason_codes = models.JSONField(default=list, blank=True)
    note = models.TextField(blank=True)
    action_owner = models.CharField(max_length=160, blank=True)
    due_at = models.DateTimeField(null=True, blank=True)
    conflict = models.BooleanField(default=False)
    chair = models.CharField(max_length=160, blank=True)
    departmental_auth = models.CharField(max_length=160, blank=True)
    versions_seen = models.JSONField(default=dict)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


ENQUIRY_STATUSES = ("new", "held", "routed", "responded", "closed")


class Enquiry(models.Model):
    AUDITED = True
    id = models.CharField(primary_key=True, max_length=40, default=new_enquiry_id)
    reference = models.CharField(max_length=30, unique=True)
    project = models.ForeignKey(Project, null=True, blank=True, on_delete=models.SET_NULL, related_name="enquiries")
    project_ref = models.CharField(max_length=40, blank=True)
    project_title = models.CharField(max_length=300, blank=True)
    partner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                related_name="enquiries")
    partner_name = models.CharField(max_length=160)
    organisation = models.CharField(max_length=200)
    email = models.EmailField()
    phone = models.CharField(max_length=40, blank=True)
    reason = models.CharField(max_length=60, blank=True)
    reason_other = models.TextField(blank=True)
    message = models.TextField()
    consent = models.BooleanField(default=False)
    status = models.CharField(max_length=12, choices=[(s, s) for s in ENQUIRY_STATUSES], default="new",
                              db_index=True)
    priority = models.CharField(max_length=8, choices=[(p, p) for p in ("low", "normal", "high")], default="normal")
    routed_to = models.CharField(max_length=200, blank=True)
    routed_to_institution = models.ForeignKey(Institution, null=True, blank=True, on_delete=models.SET_NULL,
                                              related_name="routed_enquiries")
    routed_by = models.CharField(max_length=160, blank=True)
    routed_at = models.DateTimeField(null=True, blank=True)
    response_due_at = models.DateTimeField(null=True, blank=True)
    institution_response = models.TextField(blank=True)
    close_outcome = models.TextField(blank=True)
    ir_notes = models.TextField(blank=True)
    messages = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "enquiries"

    def __str__(self):
        return self.reference


class EnquiryAttachment(models.Model):
    MEDIA_SUBDIR = "enquiries/attachments"
    id = models.CharField(primary_key=True, max_length=40, default=new_attachment_id)
    enquiry = models.ForeignKey(Enquiry, on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField(upload_to=uuid_upload_to, storage=restricted_storage, blank=True)
    url = models.URLField(max_length=500, blank=True)
    name = models.CharField(max_length=255)
    size = models.PositiveIntegerField(default=0)
    content_type = models.CharField(max_length=120, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(default=timezone.now)


AUDIENCES = ("all",) + tuple(r for r in (
    "superadmin", "nbte_desk_officer", "ir_officer", "review_committee", "ict_publisher",
    "institution_desk_officer", "industry_partner"))


class Notification(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_generic_id)
    audience = models.CharField(max_length=32, choices=[(a, a) for a in AUDIENCES])
    # Optional narrowing: only this user (or this institution's users) see it.
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE,
                                  related_name="direct_notifications")
    institution = models.ForeignKey(Institution, null=True, blank=True, on_delete=models.CASCADE)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    link = models.CharField(max_length=300, blank=True)
    tone = models.CharField(max_length=10, choices=TONES, default="info")
    read_by = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]


class Activity(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_generic_id)
    actor = models.CharField(max_length=160)
    role = models.CharField(max_length=60, blank=True)
    action = models.CharField(max_length=200)
    old_value = models.CharField(max_length=200, blank=True)
    new_value = models.CharField(max_length=200, blank=True)
    project = models.ForeignKey(Project, null=True, blank=True, on_delete=models.CASCADE, related_name="activity")
    tone = models.CharField(max_length=10, choices=TONES, default="info")
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "activity"


class RequestType(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_request_type_id)
    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    group = models.CharField(max_length=20, default="Submission")
    sla_days = models.PositiveIntegerField(default=14)
    requires_approval = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["name"]


class Rule(models.Model):
    id = models.CharField(primary_key=True, max_length=40, default=new_rule_id)
    code = models.CharField(max_length=40, unique=True)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    module = models.CharField(max_length=40, blank=True)
    severity = models.CharField(max_length=10, choices=[(s, s) for s in ("info", "warning", "critical")],
                                default="info")
    enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["code"]


DEFAULT_SETTINGS = {
    "portalName": "NBTE TVET Research & Innovation Portal",
    "supportEmail": "innovation@nbte.gov.ng",
    "organisation": "National Board for Technical Education",
    "brandTagline": "Research & Innovation",
    "contactPhone": "+234 9 291 0000",
    "contactAddress": "Plot B, Bida Road, Garki, Abuja, FCT, Nigeria",
    "academicYear": "2026",
    "simulatedEmail": False,
    "publicationGate": True,
    "showDemoCredentials": False,
    "allowSelfRegistration": True,
    "requireEmailVerification": False,
    "defaultRole": "institution_desk_officer",
    "reviewPassScore": 60,
    "submissionOpen": True,
    "maintenanceMode": False,
    "itemsPerPage": 10,
    "demoRibbon": False,
    "defaultReviewDays": 14,
    "defaultEnquiryDays": 10,
    "showScoresToInstitutions": False,
}


class PortalSettings(models.Model):
    """Singleton (pk='singleton'). ``data`` holds the camelCase keys the UI uses."""
    id = models.CharField(primary_key=True, max_length=20, default="singleton")
    data = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(id="singleton", defaults={"data": dict(DEFAULT_SETTINGS)})
        return obj

    @classmethod
    def current(cls):
        return {**DEFAULT_SETTINGS, **(cls.load().data or {})}


class RolePermission(models.Model):
    role = models.CharField(max_length=32)
    module = models.CharField(max_length=40)
    actions = models.JSONField(default=list)

    class Meta:
        unique_together = [("role", "module")]
        ordering = ["role", "module"]
