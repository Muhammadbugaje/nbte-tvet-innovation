"""Audit trail via plain Django signals (ported from NBTE ICT ``core/audit.py``).

Opt a model in with ``AUDITED = True`` (accounts.User is always registered).
``AUDIT_EXCLUDE_FIELDS`` are recorded as changed ("***") but their values are
never written. The actor, impersonator and IP come from ``core.context``.
"""
import datetime
import decimal
import uuid

from django.db.models.signals import post_delete, post_save, pre_save

from . import context

_REDACTED = "***"


def _jsonable(value):
    if value is None or isinstance(value, (bool, int, float, str, list, dict)):
        return value
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return value.isoformat()
    if isinstance(value, (decimal.Decimal, uuid.UUID)):
        return str(value)
    return str(value)


def _field_values(instance):
    ignored = {"created_at", "updated_at", *getattr(instance, "AUDIT_IGNORE_FIELDS", ())}
    return {f.name: _jsonable(f.value_from_object(instance))
            for f in instance._meta.concrete_fields if f.name not in ignored}


def _redact(instance, key, value):
    return _REDACTED if key in getattr(instance, "AUDIT_EXCLUDE_FIELDS", ()) else value


def _real(user):
    return user if getattr(user, "pk", None) else None


def log(action, instance, actor=None, changes=None, note="", model_label=None, object_pk=None, object_repr=None):
    """Record one action. ``instance`` may be None for things that are not rows
    (smart settings): pass model_label / object_pk / object_repr instead."""
    from .models import AuditLogEntry

    actor = _real(actor) or _real(context.get("actor"))
    impersonator = _real(context.get("impersonator"))
    return AuditLogEntry.objects.create(
        actor=actor, impersonator=impersonator,
        actor_repr=(str(actor) if actor else "system")[:255]
        + (f" (as by {impersonator.email})" if impersonator else ""),
        action=str(action)[:64],
        model_label=model_label or (instance._meta.label if instance is not None else "core.system"),
        object_pk=str(object_pk if object_pk is not None else getattr(instance, "pk", "")),
        object_repr=str(object_repr if object_repr is not None else (instance if instance is not None else ""))[:255], changes=changes or {}, note=(note or "")[:255],
        ip=context.get("ip") or "",
    )


def _pre_save(sender, instance, raw=False, **kwargs):
    if raw:
        return
    instance._audit_old = None
    if instance.pk:
        old = sender._base_manager.filter(pk=instance.pk).first()
        if old is not None:
            instance._audit_old = _field_values(old)


def _post_save(sender, instance, created=False, raw=False, **kwargs):
    if raw:
        return
    new = _field_values(instance)
    old = getattr(instance, "_audit_old", None)
    if created or old is None:
        changes = {k: {"new": _redact(instance, k, v)} for k, v in new.items() if v not in (None, "", [], {})}
        log("create", instance, changes=changes)
        return
    diff = {k: {"old": _redact(instance, k, old.get(k)), "new": _redact(instance, k, v)}
            for k, v in new.items() if old.get(k) != v}
    if diff:
        log("update", instance, changes=diff)


def _post_delete(sender, instance, **kwargs):
    log("delete", instance, note="deleted")


def register(model):
    uid = f"audit-{model._meta.label}"
    pre_save.connect(_pre_save, sender=model, dispatch_uid=f"{uid}-pre", weak=False)
    post_save.connect(_post_save, sender=model, dispatch_uid=f"{uid}-post", weak=False)
    post_delete.connect(_post_delete, sender=model, dispatch_uid=f"{uid}-del", weak=False)
