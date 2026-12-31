from django.conf import settings
from django.db import models
from django.utils import timezone


class AuditLogEntry(models.Model):
    """Append-only trail of who did what (ported from NBTE ICT core.audit).

    ``impersonator`` is the real superadmin when the action ran inside an
    act-as session, so impersonated changes are never anonymous.
    """
    CREATE, UPDATE, DELETE = "create", "update", "delete"

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                              related_name="audit_entries")
    impersonator = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                     related_name="audit_entries_as_impersonator")
    actor_repr = models.CharField(max_length=255, blank=True)
    action = models.CharField(max_length=64, db_index=True)
    model_label = models.CharField(max_length=100, db_index=True)
    object_pk = models.CharField(max_length=64, db_index=True)
    object_repr = models.CharField(max_length=255, blank=True)
    changes = models.JSONField(default=dict, blank=True)
    note = models.CharField(max_length=255, blank=True)
    ip = models.CharField(max_length=45, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "audit log entries"

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.actor_repr} {self.action} {self.model_label}:{self.object_pk}"


class ImpersonationSession(models.Model):
    """An audited, time-boxed act-as session (ported from NBTE ICT)."""
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    target = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    READ, WRITE = "read", "write"
    reason = models.CharField(max_length=255, blank=True)
    mode = models.CharField(max_length=5, choices=[(READ, "Read-only"), (WRITE, "Can make changes")], default=READ)
    started_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)
    end_reason = models.CharField(max_length=20, blank=True)  # stopped | expired | ended_by_admin
    request_count = models.PositiveIntegerField(default=0)
    page_log = models.JSONField(default=list, blank=True)  # [{m, p, t}] capped at PAGE_LOG_CAP
    ip = models.CharField(max_length=45, blank=True)

    PAGE_LOG_CAP = 200

    class Meta:
        ordering = ["-started_at"]


class ConfigEntry(models.Model):
    """A smart setting that differs from its catalogue default (core/settings_catalogue.py)."""
    key = models.CharField(primary_key=True, max_length=80)
    value = models.JSONField()
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]

    def __str__(self):
        return f"{self.key} = {self.value!r}"
