"""Allowed project status changes (spec D2)."""
ALLOWED = {
    "draft": ["submitted", "withdrawn"],
    "submitted": ["under_review", "withdrawn"],
    "under_review": ["approved", "hold", "rejected", "withdrawn"],
    "hold": ["under_review", "withdrawn"],
    "approved": ["published", "submitted", "withdrawn"],
    "published": ["approved"],
    "rejected": [],
    "withdrawn": [],
}


def _no(message):
    return {"allowed": False, "message": message}


def can_transition(frm, to, role, institution_approved=None, gate_passes=None, reason_given=None,
                   checks_approvable=None):
    h = lambda s: s.replace("_", " ")  # noqa: E731
    if frm == to:
        return _no("The project is already in that state.")
    if to not in ALLOWED.get(frm, []):
        return _no(f"A project cannot move from “{h(frm)}” to “{h(to)}”.")
    if to == "submitted" and frm == "draft":
        if role not in ("institution_desk_officer", "superadmin"):
            return _no("Only the institution can submit its own draft.")
        if institution_approved is False:
            return _no("The institution is not approved for submission.")
    if to == "under_review" and frm == "submitted" and role not in ("nbte_desk_officer", "superadmin"):
        return _no("Only the NBTE desk can assign a reviewer.")
    if frm == "under_review":
        if role not in ("review_committee", "superadmin"):
            return _no("Only the assigned reviewer can record a decision.")
        if to == "approved" and checks_approvable is False:
            return _no("Checks 1–7 must not be “No” before a project can be approved.")
        if to in ("hold", "rejected") and reason_given is False:
            return _no("A note is required for a Hold or Reject decision.")
    if to == "published":
        if role not in ("ict_publisher", "superadmin"):
            return _no("Only the ICT publisher can publish.")
        if gate_passes is False:
            return _no("The six-point publication gate has not passed.")
    if to == "approved" and frm == "published":
        if role not in ("ict_publisher", "superadmin"):
            return _no("Only the ICT publisher can unpublish.")
        if reason_given is False:
            return _no("A reason is required to unpublish.")
    if to == "withdrawn" and role not in ("institution_desk_officer", "superadmin"):
        return _no("Only the institution can withdraw its project.")
    return {"allowed": True, "message": "Allowed."}


def next_status_for_decision(decision):
    return {"approved": "approved", "hold": "hold"}.get(decision, "rejected")


def is_editable_by_institution(status):
    return status in ("draft", "hold")


def is_locked(status):
    return status == "published"
