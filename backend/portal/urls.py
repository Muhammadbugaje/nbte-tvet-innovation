from django.urls import path
from rest_framework.routers import SimpleRouter

from accounts import admin_api

from . import views, views_files, views_insights

router = SimpleRouter(trailing_slash=True)
router.register("projects", views.ProjectViewSet, basename="project")
router.register("enquiries", views.EnquiryViewSet, basename="enquiry")
router.register("institutions", views.InstitutionViewSet, basename="institution")
router.register("categories", views.CategoryViewSet, basename="category")
router.register("rules", views.RuleViewSet, basename="rule")
router.register("request-types", views.RequestTypeViewSet, basename="request-type")
router.register("users", views.UserViewSet, basename="user")

urlpatterns = [
    path("users/stats/", admin_api.stats),
    path("users/bulk/", admin_api.bulk),
    path("users/export/", admin_api.export),
    path("users/import/template/", admin_api.import_template),
    path("users/import/preview/", admin_api.import_preview),
    path("users/import/commit/", admin_api.import_commit),
    path("users/<str:pk>/reset-password/", admin_api.reset_password),
    path("users/<str:pk>/sessions/", admin_api.user_sessions),
    path("users/<str:pk>/sign-out/", admin_api.sign_out),
    path("users/<str:pk>/activity/", admin_api.activity),
    path("bootstrap/", views.bootstrap),
    path("dashboard/", views_insights.dashboard),
    path("search/", views_insights.search),
    path("export/<str:table>.xlsx", views_insights.export_list),
    path("projects/<str:pk>/photo/", views_files.project_photo),
    path("projects/<str:pk>/documents/", views_files.project_documents),
    path("projects/<str:pk>/documents/<str:doc_id>/", views_files.project_document),
    path("projects/<str:pk>/documents/<str:doc_id>/link/", views_files.project_document_link),
    path("enquiries/<str:pk>/attachments/", views_files.enquiry_attachments),
    path("enquiries/<str:pk>/attachments/<str:att_id>/link/", views_files.enquiry_attachment_link),
    path("public/projects/", views.public_projects),
    path("public/projects/<str:slug>/", views.public_project),
    path("public/enquiries/", views.public_enquiry),
    path("notifications/read-all/", views.notifications_read_all),
    path("notifications/<str:pk>/read/", views.notification_read),
    path("settings/", views.portal_settings),
    path("permissions/", views.permissions_list),
    path("permissions/reset/", views.permissions_reset),
    path("permissions/<str:role>/<str:module>/", views.permission_set),
    path("reviewers/", views.reviewers),
] + router.urls
