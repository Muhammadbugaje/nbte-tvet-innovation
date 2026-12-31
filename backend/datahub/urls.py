from django.urls import path

from . import views

urlpatterns = [
    path("tables/", views.tables),
    path("tables/<str:key>/preview/", views.table_preview),
    path("export/", views.export),
    path("import/preview/", views.import_preview),
    path("import/commit/", views.import_commit),
    path("jobs/", views.jobs),
    path("jobs/<int:pk>/download/", views.job_download),
]
