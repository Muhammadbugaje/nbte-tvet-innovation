from django.conf import settings
from django.db import models
from django.utils import timezone

from core.storage import restricted_storage, uuid_upload_to

KINDS = [
    ("project_dossier", "Project dossier"),
    ("publication_certificate", "Publication certificate"),
    ("enquiry_referral_letter", "Enquiry referral letter"),
]


class IssuedDocument(models.Model):
    """A generated PDF with a verification token + short code (ported from NBTE ICT documents)."""
    MEDIA_SUBDIR = "documents/issued"
    AUDITED = True

    kind = models.CharField(max_length=40, choices=KINDS)
    subject_type = models.CharField(max_length=20)  # project | enquiry
    subject_id = models.CharField(max_length=40, db_index=True)
    title = models.CharField(max_length=300)
    reference = models.CharField(max_length=60, blank=True)
    institution_name = models.CharField(max_length=200, blank=True)
    token = models.CharField(max_length=40, unique=True)
    short_code = models.CharField(max_length=20, unique=True)
    digest = models.CharField(max_length=64)
    watermark = models.CharField(max_length=80, blank=True)
    file = models.FileField(upload_to=uuid_upload_to, storage=restricted_storage)
    status = models.CharField(max_length=12, default="valid",
                              choices=[(s, s) for s in ("valid", "superseded", "revoked")])
    revoked_reason = models.CharField(max_length=255, blank=True)
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    issued_at = models.DateTimeField(default=timezone.now)
    verify_count = models.PositiveIntegerField(default=0)
    last_verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-issued_at"]

    def __str__(self):
        return f"{self.get_kind_display()} {self.short_code}"


class VerificationLog(models.Model):
    document = models.ForeignKey(IssuedDocument, null=True, blank=True, on_delete=models.SET_NULL)
    query = models.CharField(max_length=80)
    result = models.CharField(max_length=20)
    ip = models.CharField(max_length=45, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
