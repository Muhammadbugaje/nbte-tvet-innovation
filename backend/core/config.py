"""Read and change smart settings (port of NBTE ICT ``config.registry``).

    get(key)                     -> typed value (stored or catalogue default)
    set_value(key, raw, actor)   -> typed value; validates, audits, clears cache
    reset(key, actor)            -> default
    describe(key)                -> dict for the API
"""
from django.core.cache import cache

from .errors import RuleError
from .settings_catalogue import BY_KEY, GROUP_ORDER, SETTINGS

_CACHE = "cfg:v1:"
_TRUE = {"true", "1", "yes", "on"}
_FALSE = {"false", "0", "no", "off"}


class UnknownSetting(KeyError):
    pass


def _spec(key):
    try:
        return BY_KEY[key]
    except KeyError:
        raise UnknownSetting(key) from None


def coerce(spec, raw):
    """Turn raw input into the setting's type, or raise RuleError."""
    if spec.type == "bool":
        if isinstance(raw, bool):
            return raw
        text = str(raw).strip().lower()
        if text in _TRUE:
            return True
        if text in _FALSE:
            return False
        raise RuleError(f"“{spec.label}” must be on or off.", {"value": "Choose on or off."})
    if spec.type == "int":
        try:
            if isinstance(raw, bool):
                raise ValueError
            value = int(str(raw).strip())
        except (TypeError, ValueError):
            raise RuleError(f"“{spec.label}” must be a whole number.", {"value": "Enter a whole number."}) from None
        if spec.min is not None and value < spec.min:
            raise RuleError(f"“{spec.label}” must be at least {spec.min}.", {"value": f"At least {spec.min}."})
        if spec.max is not None and value > spec.max:
            raise RuleError(f"“{spec.label}” must be at most {spec.max}.", {"value": f"At most {spec.max}."})
        return value
    if spec.type == "choice":
        if raw not in spec.choices:
            raise RuleError(f"“{spec.label}” must be one of: {', '.join(spec.choices)}.")
        return raw
    value = str(raw if raw is not None else "").strip()
    if spec.max is not None and len(value) > spec.max:
        raise RuleError(f"“{spec.label}” must be at most {spec.max} characters.")
    return value


def _stored(key):
    from .models import ConfigEntry
    hit = cache.get(_CACHE + key, "__miss__")
    if hit != "__miss__":
        return hit
    row = ConfigEntry.objects.filter(key=key).values_list("value", flat=True).first()
    cache.set(_CACHE + key, row, 300)
    return row


def get(key, default=None):
    spec = BY_KEY.get(key)
    if spec is None:
        return default
    raw = _stored(key)
    if raw is None:
        return spec.default
    try:
        return coerce(spec, raw)
    except RuleError:
        return spec.default


def set_value(key, raw, actor=None):
    from . import audit
    from .models import ConfigEntry
    spec = _spec(key)
    value = coerce(spec, raw)
    old = get(key)
    ConfigEntry.objects.update_or_create(key=key, defaults={"value": value, "updated_by": actor})
    cache.delete(_CACHE + key)
    if old != value:
        audit.log("config_change", None, actor=actor, model_label="core.config", object_pk=key,
                  object_repr=spec.label, changes={"value": {"old": old, "new": value}},
                  note=f"{spec.label} changed")
    return value


def reset(key, actor=None):
    from . import audit
    from .models import ConfigEntry
    spec = _spec(key)
    old = get(key)
    ConfigEntry.objects.filter(key=key).delete()
    cache.delete(_CACHE + key)
    if old != spec.default:
        audit.log("config_change", None, actor=actor, model_label="core.config", object_pk=key,
                  object_repr=spec.label, changes={"value": {"old": old, "new": spec.default}},
                  note=f"{spec.label} reset to default")
    return spec.default


def describe(key):
    from .models import ConfigEntry
    spec = _spec(key)
    row = ConfigEntry.objects.filter(key=key).select_related("updated_by").first()
    return {
        "key": spec.key, "label": spec.label, "description": spec.description, "type": spec.type,
        "group": spec.group, "value": get(key), "default": spec.default, "is_default": row is None,
        "min": spec.min, "max": spec.max, "choices": list(spec.choices),
        "updated_at": row.updated_at.isoformat() if row else None,
        "updated_by": row.updated_by.full_name if row and row.updated_by else None,
    }


def grouped():
    groups = []
    for name in GROUP_ORDER:
        entries = [describe(s.key) for s in SETTINGS if s.group == name]
        if entries:
            groups.append({"name": name, "entries": entries})
    return groups
