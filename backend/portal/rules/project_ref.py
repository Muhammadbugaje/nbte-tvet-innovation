"""Project reference numbers: NBTE/CODE/YEAR/NNNN (serials compared as numbers)."""
import re

MIN_YEAR, MAX_YEAR = 2020, 2100
_REF = re.compile(r"^NBTE/([A-Za-z0-9]{2,8})/(\d{4})/(\d+)$", re.I)


def validate_ref_parts(code="", year=None, serial=None):
    errors = []
    code = (code or "").strip().upper()
    if not code:
        errors.append("Institution code is required.")
    elif not re.match(r"^[A-Z0-9]{2,8}$", code):
        errors.append("Institution code must be 2–8 letters or digits.")
    if not isinstance(year, int):
        errors.append("Year must be a whole number.")
    elif not MIN_YEAR <= year <= MAX_YEAR:
        errors.append(f"Year must be between {MIN_YEAR} and {MAX_YEAR}.")
    if not isinstance(serial, int) or serial < 1:
        errors.append("Serial must be a whole number of at least 1.")
    return errors


def make_project_ref(code, year, serial):
    errors = validate_ref_parts(code, year, serial)
    if errors:
        raise ValueError(" ".join(errors))
    return f"NBTE/{code.strip().upper()}/{year}/{serial:04d}"


def parse_project_ref(ref):
    m = _REF.match((ref or "").strip())
    if not m:
        return None
    return {"raw": ref.strip(), "code": m.group(1).upper(), "year": int(m.group(2)), "serial": int(m.group(3))}


def next_serial(projects, code, year):
    wanted, highest = code.strip().upper(), 0
    for p in projects:
        ref = p.get("project_ref") if isinstance(p, dict) else getattr(p, "project_ref", "")
        parsed = parse_project_ref(ref or "")
        if parsed and parsed["code"] == wanted and parsed["year"] == year:
            highest = max(highest, parsed["serial"])
    return highest + 1


def next_project_ref(projects, code, year):
    return make_project_ref(code, year, next_serial(projects, code, year))
