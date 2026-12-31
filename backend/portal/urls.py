from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter(trailing_slash=True)
router.register("projects", views.ProjectViewSet, basename="project")
router.register("enquiries", views.EnquiryViewSet, basename="enquiry")
router.register("institutions", views.InstitutionViewSet, basename="institution")
router.register("categories", views.CategoryViewSet, basename="category")
router.register("rules", views.RuleViewSet, basename="rule")
router.register("request-types", views.RequestTypeViewSet, basename="request-type")
router.register("users", views.UserViewSet, basename="user")

urlpatterns = [
    path("bootstrap/", views.bootstrap),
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
