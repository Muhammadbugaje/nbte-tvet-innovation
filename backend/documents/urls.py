from django.urls import path

from . import views

urlpatterns = [
    path("documents/", views.documents),
    path("documents/issue/", views.issue_view),
    path("documents/<int:pk>/download/", views.download),
    path("documents/<int:pk>/revoke/", views.revoke),
    path("verify/<str:code>/", views.verify),
]
