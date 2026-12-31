from django.http import JsonResponse


def healthz(request):
    """Platform health check: no DB hit, never redirected."""
    return JsonResponse({"ok": True, "service": "nbte-tvet-api"})
