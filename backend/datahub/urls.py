from django.urls import path

from . import views

urlpatterns = [
    path("tables/", views.tables),
    path("export/", views.export),
    path("import/preview/", views.import_preview),
    path("import/commit/", views.import_commit),
]
