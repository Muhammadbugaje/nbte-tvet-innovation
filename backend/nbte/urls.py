from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from core import impersonation, system
from core.views import audit_list, config_list, config_reset, config_update
from core.files import download
from core.health import healthz

urlpatterns = [
    path("healthz", healthz),
    path("api/v1/files/<str:token>/", download),
    path("admin/", admin.site.urls),
    path("api/v1/auth/", include("accounts.urls")),
    path("api/v1/audit/", audit_list),
    path("api/v1/system/status/", system.status),
    path("api/v1/config/", config_list),
    path("api/v1/config/<str:key>/reset/", config_reset),
    path("api/v1/config/<str:key>/", config_update),
    path("api/v1/impersonate/stop/", impersonation.stop),
    path("api/v1/impersonate/sessions/", impersonation.sessions),
    path("api/v1/impersonate/sessions/<int:pk>/", impersonation.session_detail),
    path("api/v1/impersonate/sessions/<int:pk>/end/", impersonation.session_end),
    path("api/v1/impersonate/people/", impersonation.people),
    path("api/v1/impersonate/<str:user_id>/", impersonation.start),
    path("api/v1/datahub/", include("datahub.urls")),
    path("api/v1/", include("documents.urls")),
    path("api/v1/", include("portal.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]

if settings.SERVE_MEDIA:
    from django.views.static import serve
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]
