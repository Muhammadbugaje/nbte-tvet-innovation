from django.contrib import admin

from . import models as m


@admin.register(m.Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("project_ref", "title", "institution_name", "status", "updated_at")
    list_filter = ("status", "category")
    search_fields = ("title", "project_ref", "institution_name")


@admin.register(m.Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ("reference", "organisation", "status", "priority", "created_at")
    list_filter = ("status", "priority")
    search_fields = ("reference", "organisation", "email")


for model in (m.Institution, m.Category, m.ProjectDocument, m.Review, m.EnquiryAttachment, m.Notification,
              m.Activity, m.RequestType, m.Rule, m.PortalSettings, m.RolePermission):
    admin.site.register(model)
