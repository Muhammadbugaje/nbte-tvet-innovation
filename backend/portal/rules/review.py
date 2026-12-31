"""Review checks, scoring and decisions (spec D6)."""
import math

from . import REVIEW_CHECKS, REVIEW_CRITERIA, REVIEW_REASON_CODES


def _num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def calculate_score(scores):
    total = 0
    for i in range(1, len(REVIEW_CRITERIA) + 1):
        v = _num(scores.get(f"s{i}") or 0)
        if v is None:
            continue
        total += min(10, max(0, round(v)))
    return total


def grade_for_total(total):
    return "A" if total >= 80 else "B" if total >= 60 else "C" if total >= 40 else "D"


def scoring_complete(scores):
    return all(scores.get(f"s{i}") not in ("", None) and _num(scores.get(f"s{i}")) is not None
               for i in range(1, len(REVIEW_CRITERIA) + 1))


def can_approve_review(checks, reason_codes=()):
    for i in range(1, 8):
        if (checks.get(f"c{i}") or {}).get("answer") == "no":
            return False
    clearance_no = (checks.get("c8") or {}).get("answer") == "no"
    content_no = any((checks.get(k) or {}).get("answer") == "no" for k in ("c9", "c10"))
    if clearance_no and "Clearance pending" not in reason_codes:
        return False
    if content_no and "Restricted content" not in reason_codes:
        return False
    return True


def validate_review(d):
    errors, warnings = [], []
    checks = d.get("checks") or {}
    for i in range(1, len(REVIEW_CHECKS) + 1):
        c = checks.get(f"c{i}") or {}
        if not c.get("answer"):
            errors.append(f"Check {i} must be answered Yes, No or Not applicable.")
        elif c["answer"] == "na" and not (c.get("reason") or "").strip():
            errors.append(f"Check {i} is “Not applicable” and needs a reason.")
    decision = d.get("decision") or ""
    codes = d.get("reason_codes") or []
    if not decision:
        errors.append("Choose a decision: Approved, Hold or Reject.")
    if not codes:
        errors.append("Select at least one reason code.")
    for code in codes:
        if code not in REVIEW_REASON_CODES:
            errors.append(f"Unknown reason code: {code}.")
    note = (d.get("note") or "").strip()
    if decision in ("hold", "reject") and not note:
        errors.append("A note is required for a Hold or Reject decision.")
    if decision == "hold" and not (d.get("action_owner") or "").strip():
        errors.append("A Hold needs an action owner.")
    if decision == "hold" and not d.get("due_at"):
        errors.append("A Hold needs a due date.")
    if not d.get("conflict"):
        errors.append("Confirm that you have no conflict of interest.")
    approvable = can_approve_review(checks, codes)
    if decision == "approved" and not approvable:
        errors.append("Approved is blocked: a check from 1–7 is “No”, or checks 8–10 need a matching reason code.")
    scores = d.get("scores") or {}
    if scores and scoring_complete(scores):
        warnings.append("Optional scoring is complete; the grade has been calculated.")
    return {"ok": not errors, "errors": errors, "warnings": warnings, "approvable": approvable}
