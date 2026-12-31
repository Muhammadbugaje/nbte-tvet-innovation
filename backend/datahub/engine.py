"""Data Hub engine: Excel export and previewed import (slimmed from NBTE ICT core/datahub/engine.py).

Workbook layout
---------------
* ``README``  what the file holds, the import order and the cell conventions.
* one sheet per table, in dependency order; row 1 holds the field names
  (each header carries a comment: label + type); one row per record below.
* ``__meta``  hidden: sheet title -> table key + format version, so a
  renamed sheet still imports.

Cell conventions
----------------
* Primary keys and links are the TEXT ids the portal uses (``inst-fpb``).
* JSON fields hold JSON text; date-times ISO 8601; booleans TRUE/FALSE.
* Text that starts with = + - @ is written with a leading apostrophe so
  Excel never runs it as a formula; real formula cells are refused on import.

Import
------
Every sheet is an upsert keyed on ``id``. Nothing is deleted. The whole run
is ONE transaction: if any row has an error nothing is written, and a
preview is the same run rolled back, so its counts are exact.
"""
import datetime as dt
import io
import json
import re

from django.db import models, transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from . import registry

FORMAT_VERSION = 1
FORMULA_PREFIXES = ("=", "+", "-", "@")
META_SHEET, README_SHEET = "__meta", "README"
MAX_ROWS = 50_000  # fallback; the live limit is the imports.max_rows smart setting


def max_rows():
    from core import config
    return int(config.get("imports.max_rows", MAX_ROWS))
_ILLEGAL = re.compile(r"[\000-\010]|[\013-\014]|[\016-\037]")


class HubError(Exception):
    """The whole workbook is refused."""


class _Rollback(Exception):
    pass


def neutral(text):
    text = _ILLEGAL.sub("", text)
    return "'" + text if text.startswith(FORMULA_PREFIXES) else text


def unneutral(text):
    if len(text) > 1 and text[0] == "'" and text[1:].startswith(FORMULA_PREFIXES):
        return text[1:]
    return text


def _cell(field, value):
    if value is None:
        return None
    if isinstance(field, models.JSONField):
        return neutral(json.dumps(value, ensure_ascii=False))
    if isinstance(value, dt.datetime):
        return value.isoformat()
    if isinstance(value, (bool, int, float)):
        return value
    return neutral(str(value))


# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------
def export_workbook(table_keys, include_rows=True):
    from openpyxl import Workbook
    from openpyxl.comments import Comment
    from openpyxl.styles import Alignment, Font, PatternFill

    tables = registry.resolve(table_keys)
    wb = Workbook()
    readme = wb.active
    readme.title = README_SHEET
    meta = wb.create_sheet(META_SHEET)
    meta.append(["sheet", "table", "format_version"])
    head_font = Font(bold=True, color="FFFFFF")
    head_fill = PatternFill("solid", fgColor="1F6B3E")
    counts = {}
    for t in tables:
        ws = wb.create_sheet(t.title)
        meta.append([t.title, t.key, FORMAT_VERSION])
        fields = t.fields()
        ws.append([f.attname for f in fields])
        for i, f in enumerate(fields, start=1):
            c = ws.cell(row=1, column=i)
            c.font, c.fill = head_font, head_fill
            kind = "link → " + f.related_model._meta.verbose_name if f.is_relation else f.get_internal_type()
            c.comment = Comment(f"{f.verbose_name} ({kind})", "NBTE Data Hub")
            ws.column_dimensions[c.column_letter].width = 18 if f.attname != "id" else 16
        n = 0
        if include_rows:
            for obj in t.queryset():
                ws.append([_cell(f, f.value_from_object(obj)) for f in fields])
                n += 1
        ws.freeze_panes = "B2"
        counts[t.title] = n
    meta.sheet_state = "hidden"

    readme.column_dimensions["A"].width = 28
    readme.column_dimensions["B"].width = 90
    readme.append(["NBTE TVET Innovation Portal — Data Hub export"])
    readme["A1"].font = Font(bold=True, size=14, color="1F6B3E")
    readme.append(["Exported", timezone.localtime().strftime("%d %b %Y %H:%M")])
    readme.append(["Format version", FORMAT_VERSION])
    readme.append([])
    readme.append(["Sheet (import order)", "Rows"])
    readme["A5"].font = readme["B5"].font = Font(bold=True)
    for t in tables:
        readme.append([t.title, counts[t.title]])
    readme.append([])
    for line in ("Edit cells and import the file again: each row is matched on its id.",
                 "Every row needs an id. To add a record, give it a new unique id (e.g. cat-agr).",
                 "Rows are never deleted by an import. Errors stop the whole import; preview first.",
                 "JSON columns hold JSON text. Dates are ISO 8601. Booleans are TRUE / FALSE.",
                 "Text beginning with = + - @ is stored with a leading apostrophe and is never a formula."):
        readme.append(["", line])
    for row in readme.iter_rows(min_row=7):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical="top")
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


# ---------------------------------------------------------------------------
# Import
# ---------------------------------------------------------------------------
class CellError(ValueError):
    pass


def _coerce(field, raw):
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        if isinstance(field, models.JSONField):
            return field.get_default()
        if field.null:
            return None
        if isinstance(field, (models.CharField, models.TextField)):
            return ""
        if field.has_default():
            return field.get_default()
        raise CellError(f"“{field.attname}” is required.")
    if isinstance(raw, str):
        if raw.startswith("="):
            raise CellError(f"“{field.attname}” holds a formula; formulas are never imported.")
        raw = unneutral(raw)
    if isinstance(field, models.BooleanField):
        if isinstance(raw, bool):
            return raw
        text = str(raw).strip().lower()
        if text in ("true", "yes", "1", "y"):
            return True
        if text in ("false", "no", "0", "n"):
            return False
        raise CellError(f"“{field.attname}” must be TRUE or FALSE (got “{raw}”).")
    if isinstance(field, (models.IntegerField, models.PositiveIntegerField)):
        try:
            return int(float(raw))
        except (TypeError, ValueError):
            raise CellError(f"“{field.attname}” must be a whole number (got “{raw}”).") from None
    if isinstance(field, models.DateTimeField):
        if isinstance(raw, dt.datetime):
            value = raw
        else:
            value = parse_datetime(str(raw))
            if value is None:
                raise CellError(f"“{field.attname}” must be an ISO date-time (got “{raw}”).")
        return value if timezone.is_aware(value) else timezone.make_aware(value)
    if isinstance(field, models.JSONField):
        try:
            return json.loads(raw) if isinstance(raw, str) else raw
        except ValueError:
            raise CellError(f"“{field.attname}” must be valid JSON.") from None
    text = str(raw)
    if field.choices and text not in {str(k) for k, _ in field.choices}:
        raise CellError(f"“{field.attname}” cannot be “{text}”.")
    if getattr(field, "max_length", None) and len(text) > field.max_length:
        raise CellError(f"“{field.attname}” is longer than {field.max_length} characters.")
    return text


def _read(fileobj):
    from openpyxl import load_workbook
    try:
        wb = load_workbook(fileobj, read_only=True, data_only=False)
    except Exception as exc:
        raise HubError("This is not an Excel workbook (.xlsx) the Data Hub can read.") from exc
    mapping = {}
    if META_SHEET in wb.sheetnames:
        for row in wb[META_SHEET].iter_rows(min_row=2, values_only=True):
            if row and row[0] and row[1]:
                mapping[row[0]] = row[1]
    for t in registry.TABLES.values():
        mapping.setdefault(t.title, t.key)
    sheets = []
    for name in wb.sheetnames:
        key = mapping.get(name)
        if not key or key not in registry.TABLES:
            continue
        rows = list(wb[name].iter_rows(values_only=True))
        limit = max_rows()
        if len(rows) > limit:
            raise HubError(f"“{name}” has more than {limit} rows.")
        sheets.append((registry.TABLES[key], rows))
    if not sheets:
        raise HubError("No Data Hub sheets were found in this workbook.")
    order = list(registry.TABLES)
    return sorted(sheets, key=lambda s: order.index(s[0].key))


def _empty_report():
    return {"new": 0, "changed": 0, "unchanged": 0, "errors": 0, "error_rows": []}


def import_workbook(fileobj, dry_run=True):
    sheets = _read(fileobj)
    report = {"sheets": {}, "errors": 0, "applied": False, "dry_run": dry_run}
    try:
        with transaction.atomic():
            for table, rows in sheets:
                rep = report["sheets"].setdefault(table.key, _empty_report())
                if not rows:
                    continue
                header = [str(h).strip() if h is not None else "" for h in rows[0]]
                fields = {f.attname: f for f in table.fields()}
                if "id" not in header:
                    rep["errors"] += 1
                    rep["error_rows"].append({"row": 1, "message": "The sheet has no “id” column."})
                    continue
                for n, values in enumerate(rows[1:], start=2):
                    if values is None or all(v in (None, "") for v in values):
                        continue
                    raw = dict(zip(header, values))
                    try:
                        data = {k: _coerce(fields[k], v) for k, v in raw.items() if k in fields}
                        pk = data.pop("id", None)
                        if not pk:
                            raise CellError("“id” is required.")
                        table.validate(data)
                        obj = table.model._base_manager.filter(pk=pk).first()
                        if obj is None:
                            obj = table.model(pk=pk, **data)
                            obj.full_clean(validate_unique=True, exclude=table.clean_exclude)
                            with transaction.atomic():
                                obj.save(force_insert=True)
                            rep["new"] += 1
                        else:
                            changed = {k: v for k, v in data.items() if getattr(obj, k) != v}
                            if not changed:
                                rep["unchanged"] += 1
                                continue
                            for k, v in changed.items():
                                setattr(obj, k, v)
                            obj.full_clean(validate_unique=True, exclude=table.clean_exclude)
                            with transaction.atomic():
                                obj.save()
                            rep["changed"] += 1
                    except Exception as exc:  # one row's problem never hides the others
                        msg = getattr(exc, "messages", None)
                        message = "; ".join(msg) if msg else str(exc)
                        rep["errors"] += 1
                        rep["error_rows"].append({"row": n, "message": message[:300]})
                report["errors"] += rep["errors"]
            if dry_run or report["errors"]:
                raise _Rollback()
            report["applied"] = True
    except _Rollback:
        pass
    return report
