"""Request context: client IP and actor for the audit trail."""
from . import context


class RequestContextMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        from .ratelimit import client_ip
        token = context.begin(ip=client_ip(request))
        try:
            return self.get_response(request)
        finally:
            context.end(token)
