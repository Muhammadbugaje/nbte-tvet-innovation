from django.urls import path

from . import views

urlpatterns = [
    path("login/", views.login),
    path("refresh/", views.refresh),
    path("logout/", views.logout),
    path("me/", views.me),
    path("register/", views.register),
    path("password/change/", views.password_change),
    path("password/reset/", views.password_reset),
    path("password/reset/confirm/", views.password_reset_confirm),
    path("me/preferences/", views.preferences),
    path("me/export/", views.export_my_data),
    path("me/deletion-request/", views.my_deletion_request),
    path("sessions/", views.sessions),
    path("sessions/revoke-others/", views.sessions_revoke_others),
    path("sessions/<str:sid>/revoke/", views.session_revoke),
    path("deletion-requests/", views.deletion_requests),
    path("deletion-requests/<int:pk>/decide/", views.deletion_decide),
]
