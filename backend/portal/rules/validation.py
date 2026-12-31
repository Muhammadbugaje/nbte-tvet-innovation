"""Answer + enquiry validation with plain-English messages (spec D4)."""
import re

from . import PROJECT_QUESTIONS

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
NONE_LABELS = {"q16": "None yet", "q21": "None identified", "q26": "None currently"}


def answer_list(value):
    if isinstance(value, list):
        return [str(v) for v in value if v]
    if not isinstance(value, str):
        return []
    return [p.strip() for p in value.split(",") if p.strip()]


def none_exclusive_error(values, none_label):
    if none_label in values and len(values) > 1:
        return f"“{none_label}” cannot be combined with any other choice."
    return None


def is_question_visible(q, answers):
    rule = q.get("visibleWhen")
    if not rule:
        return True
    value = str(answers.get(rule["key"]) or "")
    if "equals" in rule:
        return value == rule["equals"]
    if "notEquals" in rule:
        return value != rule["notEquals"]
    return True


def validate_answers(answers, declarations=()):
    issues = []
    answers = answers or {}
    photo_uploaded = bool(str(answers.get("q29") or "").strip())
    for q in PROJECT_QUESTIONS:
        if q["type"] in ("auto", "declaration") or not is_question_visible(q, answers):
            continue
        raw = answers.get(q["key"])
        text = ", ".join(map(str, raw)) if isinstance(raw, list) else str(raw if raw is not None else "").strip()
        required = photo_uploaded if q["key"] == "q30" else q.get("required")
        if required and not text:
            issues.append({"key": q["key"], "order": q["order"], "message": f"Q{q['order']} — {q['label']} is required."})
            continue
        if q.get("maxLength") and len(text) > q["maxLength"]:
            issues.append({"key": q["key"], "order": q["order"],
                           "message": f"Q{q['order']} must be {q['maxLength']} characters or fewer (currently {len(text)})."})
        if q["type"] == "multiselect" and q["key"] in NONE_LABELS:
            err = none_exclusive_error(answer_list(raw), NONE_LABELS[q["key"]])
            if err:
                issues.append({"key": q["key"], "order": q["order"], "message": f"Q{q['order']} — {err}"})
    clearance = str(answers.get("q33") or "")
    if not photo_uploaded and clearance and clearance != "No photo":
        issues.append({"key": "q33", "order": 33,
                       "message": "Q33 — With no photograph attached, photo clearance must be “No photo”."})
    if photo_uploaded and clearance == "No photo":
        issues.append({"key": "q33", "order": 33,
                       "message": "Q33 — A photograph is attached, so clearance cannot be “No photo”."})
    decl = list(declarations or [])
    if len(decl) < 3 or not all(decl[:3]):
        issues.append({"key": "q38", "order": 38, "message": "Q38 — All three submission declarations must be ticked."})
    lead = str(answers.get("q12") or "").strip()
    if lead and not EMAIL.match(lead) and len(re.sub(r"\D", "", lead)) < 7:
        issues.append({"key": "q12", "order": 12, "message": "Q12 — Enter a valid email address or telephone number."})
    return sorted(issues, key=lambda i: i["order"])


def validate_enquiry(f):
    errors = []
    s = lambda k: str(f.get(k) or "").strip()  # noqa: E731
    if not s("partnerName"):
        errors.append("Your name is required.")
    if not s("organisation"):
        errors.append("Organisation is required.")
    if not EMAIL.match(s("email")):
        errors.append("Enter a valid email address.")
    if not s("reason"):
        errors.append("Choose a reason for the enquiry.")
    if s("reason") == "Other" and len(s("reasonOther")) < 5:
        errors.append("State your reason in a few words (at least 5 characters).")
    msg = s("message")
    if len(msg) < 20:
        errors.append("Message must be at least 20 characters.")
    if len(msg) > 1500:
        errors.append("Message must be 1,500 characters or fewer.")
    if not f.get("consent"):
        errors.append("Consent is required before the enquiry can be sent.")
    if f.get("honeypot"):
        errors.append("The enquiry could not be sent.")
    return errors
