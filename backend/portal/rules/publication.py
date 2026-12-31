"""The six-point publication gate (spec D7/D8). Returns every failed check."""
from . import g


def _declarations_complete(p):
    value = g(p, "declarations")
    if not value:
        return False
    if isinstance(value, list):
        return len(value) >= 3 and all(value[:3])
    return bool(value.get("accurate") and value.get("clearance") and value.get("permission"))


def approved_version_current(p):
    snap = g(p, "approved_snapshot")
    if not snap:
        return False
    return (snap.get("summary_version") == g(p, "summary_version")
            and snap.get("photo_version") == g(p, "photo_version")
            and snap.get("caption_version") == g(p, "caption_version")
            and snap.get("restrictions_version") == g(p, "restrictions_version")
            and bool(snap.get("photo_present")) == bool(g(p, "has_photo")))


def version_snapshot(p):
    return {"summary_version": g(p, "summary_version"), "photo_version": g(p, "photo_version"),
            "caption_version": g(p, "caption_version"), "restrictions_version": g(p, "restrictions_version"),
            "photo_present": bool(g(p, "has_photo"))}


def _check(key, label, passed, detail):
    return {"key": key, "label": label, "detail": detail, "state": "pass" if passed else "fail", "passed": passed}


def evaluate_gate(p):
    checks, reasons = [], []
    status = g(p, "status")
    status_ok = status in ("approved", "published")
    checks.append(_check("status", "Project status is Approved", status_ok,
                         ("Approved and currently published." if status == "published" else "Approved by the committee.")
                         if status_ok else f"Status is currently “{status.replace('_', ' ')}”."))
    if not status_ok:
        reasons.append("Status must be Approved before publication.")

    sc = g(p, "summary_clearance")
    summary_ok = sc == "yes"
    checks.append(_check("summary", "Summary clearance is Yes", summary_ok,
                         "The institution cleared the exact public summary." if summary_ok
                         else f"Summary clearance is “{sc}”."))
    if not summary_ok:
        reasons.append("Summary clearance must be Yes.")

    has_photo = bool(g(p, "has_photo"))
    pc = g(p, "photo_clearance")
    if has_photo:
        photo_ok = pc == "yes"
        detail = ("The uploaded photograph is cleared." if photo_ok
                  else f"Photograph is uploaded but clearance is “{pc}”.")
    else:
        photo_ok = pc == "no_photo"
        detail = ("No photograph is attached, and clearance is “No photo”." if photo_ok
                  else f"No photograph exists, but clearance says “{pc}”.")
    checks.append(_check("photo", "Photograph clearance matches the upload", photo_ok, detail))
    if not photo_ok:
        reasons.append("Photo clearance must be Yes when a photo is uploaded." if has_photo
                       else "Clearance must be “No photo” when no photo exists.")

    restrictions_ok = bool((g(p, "restrictions") or "").strip())
    checks.append(_check("restrictions", "Restrictions box is filled in", restrictions_ok,
                         "Restrictions have been stated (or “None” recorded)." if restrictions_ok
                         else "The restrictions box is empty."))
    if not restrictions_ok:
        reasons.append("Restrictions must be filled in — write “None” if there are none.")

    decl_ok = _declarations_complete(p)
    checks.append(_check("declarations", "All 3 declarations ticked", decl_ok,
                         "All three declarations are recorded." if decl_ok else "One or more declarations are missing."))
    if not decl_ok:
        reasons.append("All three declarations are required.")

    version_ok = approved_version_current(p)
    checks.append(_check("version", "Approved version is still current", version_ok,
                         "The summary, photo, caption and restrictions are unchanged since review." if version_ok
                         else "Public content changed after the review, or no approved version is recorded."))
    if not version_ok:
        reasons.append("The approved version is no longer current — re-review is required.")
    return {"ok": not reasons, "reasons": reasons, "checks": checks}


def can_publish(p):
    return evaluate_gate(p)["ok"]


def get_public_project(p):
    """Exactly four public items (+ id for linking, slug, category). Nothing else, ever."""
    if g(p, "status") != "published":
        return None
    summary = g(p, "summary") or ""
    if not summary.strip() or g(p, "summary_clearance") != "yes":
        return None
    has_photo = bool(g(p, "has_photo"))
    pc = g(p, "photo_clearance")
    if has_photo and pc != "yes":
        return None
    if not has_photo and pc != "no_photo":
        return None
    url = g(p, "photo_url")
    return {
        "id": g(p, "id"),
        "institution": g(p, "institution_name"),
        "title": g(p, "title"),
        "summary": summary,
        "photo": {"url": url, "caption": g(p, "photo_caption") or ""} if has_photo and url else None,
        "slug": g(p, "public_slug") or None,
        "category": g(p, "category"),
    }


def public_content_changed(before, after):
    return (g(before, "summary") != g(after, "summary")
            or bool(g(before, "has_photo")) != bool(g(after, "has_photo"))
            or (bool(g(before, "has_photo")) and g(before, "photo_url") != g(after, "photo_url"))
            or g(before, "photo_caption") != g(after, "photo_caption")
            or g(before, "restrictions") != g(after, "restrictions"))
