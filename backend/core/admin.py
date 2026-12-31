from django.contrib import admin

from .models import AuditLogEntry, ImpersonationSession


@admin.register(AuditLogEntry)
class AuditAdmin(admin.ModelAdmin):
    list_display = ("created_at", "actor_repr", "action", "model_label", "object_pk")
    list_filter = ("action", "model_label")
    search_fields = ("object_repr", "actor_repr", "note")

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


admin.site.register(ImpersonationSession)


from .models import ConfigEntry  # noqa: E402


@admin.register(ConfigEntry)
class ConfigEntryAdmin(admin.ModelAdmin):
    list_display = ("key", "value", "updated_by", "updated_at")
    search_fields = ("key",)
