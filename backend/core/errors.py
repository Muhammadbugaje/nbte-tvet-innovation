"""One error shape for the whole API: {"ok": false, "error": "...", "field_errors": {...}}."""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


class RuleError(Exception):
    """A business rule refused the action. Carries a human sentence for the UI."""

    def __init__(self, message, field_errors=None, status_code=400, code=None):
        super().__init__(message)
        self.message = message
        self.field_errors = field_errors or {}
        self.status_code = status_code
        self.code = code


def _flatten(detail):
    if isinstance(detail, dict):
        return {k: (" ".join(map(str, v)) if isinstance(v, list) else str(v)) for k, v in detail.items()}
    return {}


def exception_handler(exc, context):
    if isinstance(exc, RuleError):
        body = {"ok": False, "error": exc.message, "field_errors": exc.field_errors}
        if getattr(exc, "code", None):
            body["code"] = exc.code
        return Response(body, status=exc.status_code)
    if isinstance(exc, DjangoValidationError):
        msg = " ".join(exc.messages)
        return Response({"ok": False, "error": msg}, status=status.HTTP_400_BAD_REQUEST)
    response = drf_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" in data:
        body = {"ok": False, "error": str(data["detail"])}
        if getattr(data["detail"], "code", None):
            body["code"] = data["detail"].code
    else:
        fields = _flatten(data)
        body = {"ok": False, "error": next(iter(fields.values()), "Invalid request."), "field_errors": fields}
    response.data = body
    return response
