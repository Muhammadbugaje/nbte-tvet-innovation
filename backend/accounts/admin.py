from django.contrib import admin

from .models import User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("email", "full_name", "role", "institution", "status")
    list_filter = ("role", "status")
    search_fields = ("email", "full_name", "organisation")
    exclude = ("password",)


from .models import AccountDeletionRequest, UserSession  # noqa: E402


@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):
    list_display = ("user", "device", "ip", "created_at", "last_seen_at", "revoked_at")
    list_filter = ("revoked_at",)
    search_fields = ("user__email", "device", "ip")
    readonly_fields = ("id", "user", "jti", "device", "user_agent", "ip", "created_at", "last_seen_at")


@admin.register(AccountDeletionRequest)
class AccountDeletionRequestAdmin(admin.ModelAdmin):
    list_display = ("user", "status", "created_at", "decided_by", "decided_at")
    list_filter = ("status",)
    search_fields = ("user__email", "reason")
