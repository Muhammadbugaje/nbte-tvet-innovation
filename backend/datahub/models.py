"""Data Hub job history (eehub-2 DataHubJob, slimmed): every export, import
preview/commit and safety backup leaves a row; export and backup files stay in
restricted storage so an administrator can download them again."""
from django.conf import settings
from django.db import models
from django.utils import timezone


class DataHubJob(models.Model):
    EXPORT, IMPORT, BACKUP = "export", "import", "backup"
    KINDS = [(EXPORT, "Export"), (IMPORT, "Import"), (BACKUP, "Safety backup")]
    STATUSES = [("previewed", "Previewed"), ("succeeded", "Succeeded"), ("failed", "Failed")]

    kind = models.CharField(max_length=10, choices=KINDS, db_index=True)
    status = models.CharField(max_length=10, choices=STATUSES, default="succeeded")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    tables = models.JSONField(default=list, blank=True)
    summary = models.JSONField(default=dict, blank=True)
    file_path = models.CharField(max_length=200, blank=True)
    file_name = models.CharField(max_length=120, blank=True)
    token = models.CharField(max_length=40, blank=True, db_index=True)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
