"""Per-request context (contextvars): who acts, on whose behalf, from where.

The JWT authentication class fills ``actor`` / ``impersonator`` once DRF has
authenticated the request; services and the audit trail read them.
"""
import contextvars

_ctx = contextvars.ContextVar("nbte_request_ctx", default=None)


def begin(**values):
    return _ctx.set(dict(values))


def end(token):
    _ctx.reset(token)


def get(key, default=None):
    data = _ctx.get()
    return (data or {}).get(key, default)


def set(key, value):  # noqa: A001 - mirrors dict API
    data = _ctx.get()
    if data is None:
        _ctx.set({key: value})
    else:
        data[key] = value
