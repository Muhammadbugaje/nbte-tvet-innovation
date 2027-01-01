"""Workflow services — the server-side authority for every state change.

Each function is a port of the matching mutation in ``src/store/portalStore.ts``
with the same messages, plus what the browser could never enforce:

* the actor's **role** and **ownership** are checked (an institution acts only
  on its own projects; only the *assigned* reviewer records a decision);
* every change runs in a transaction, writes Activity + Notification rows,
  sends e-mail, and is captured by the audit trail;
* institution-facing notifications are scoped to that institution.

All functions raise ``core.errors.RuleError`` with a plain-English sentence.
"""
import datetime as dt
import re

from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from accounts.models import (ICT_PUBLISHER, INDUSTRY, INSTITUTION, IR_OFFICER, NBTE_DESK, REVIEWER, SUPERADMIN,
                             User)
from core import emails
from core.errors import RuleError
from core.links import clean_media_link, is_external

from .models import Activity, Enquiry, Institution, Notification, PortalSettings, Project, Review, random_slug
from .rules.enquiry import can_route_enquiry
from .rules.project_ref import next_project_ref
from .rules.publication import evaluate_gate, version_snapshot
from .rules.review import calculate_score, grade_for_total, validate_review
from .rules.transitions import can_transition, next_status_for_decision
from .rules.validation import validate_answers, validate_enquiry

ROLE_LABEL = {SUPERADMIN: "Administrator", NBTE_DESK: "NBTE Desk", IR_OFFICER: "IR Officer", REVIEWER: "Reviewer",
              ICT_PUBLISHER: "ICT Publisher", INSTITUTION: "Institution", INDUSTRY: "Industry partner"}
PUBLIC_FIELDS = ("summary", "photo", "caption", "restrictions")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def now():
    return timezone.now()


def to_dt(value):
    """Accept '2027-01-15', an ISO date-time or a datetime; return an aware datetime (or None)."""
    if not value:
        return None
    if isinstance(value, dt.datetime):
        return value if timezone.is_aware(value) else timezone.make_aware(value)
    text = str(value)
    parsed = parse_datetime(text)
    if parsed is None:
        d = parse_date(text[:10])
        if d is None:
            raise RuleError(f"“{text}” is not a valid date.")
        parsed = dt.datetime.combine(d, dt.time(17, 0))
    return parsed if timezone.is_aware(parsed) else timezone.make_aware(parsed)


def settings_value(key):
    return PortalSettings.current().get(key)


def record_activity(actor, role, action, tone="info", old_value="", new_value="", project=None):
    return Activity.objects.create(actor=str(actor)[:160], role=role, action=action[:200], tone=tone,
                                   old_value=(old_value or "")[:200], new_value=(new_value or "")[:200],
                                   project=project)


def _category(title):
    t = (title or "").lower()
    if "enquiry" in t:
        return "enquiries"
    if "showcase" in t or "deletion" in t:
        return "announcements"
    return "projects"


def _recipients(audience, institution=None, recipient=None, category=None):
    from accounts.center import wants_email
    if recipient is not None:
        return [recipient.email] if wants_email(recipient, category) else []
    qs = User.objects.filter(status="active")
    if audience != "all":
        qs = qs.filter(role=audience)
    else:
        return []  # broadcast notices are in-app only
    if institution is not None:
        qs = qs.filter(institution=institution)
    return [u.email for u in qs if wants_email(u, category)]


def notify(audience, title, body, tone="info", link="", institution=None, recipient=None, email=True,
           category=None):
    """In-app notice for everyone in ``audience``; e-mail only to people whose
    preferences allow this ``category`` and only while e-mail is switched on."""
    from core import config
    category = category or _category(title)
    n = Notification.objects.create(audience=audience, title=title, body=body, tone=tone, link=link,
                                    institution=institution, recipient=recipient)
    if email and config.get("notifications.email_enabled", True):
        from django.conf import settings
        url = f"{settings.FRONTEND_URL}{link}" if link else settings.FRONTEND_URL
        emails.send(f"[NBTE Innovation Portal] {title}", _recipients(audience, institution, recipient, category),
                    f"{body}\n\nOpen the portal: {url}\n\n— NBTE Innovation & Research")
    return n


def _actor_name(user):
    return user.full_name if user else "Portal"


def _require_role(user, *roles):
    if user is None or user.role not in roles + (SUPERADMIN,):
        raise RuleError("Your role cannot do this.", status_code=403)


def _require_own_institution(user, institution_id):
    if user.role == SUPERADMIN:
        return
    if user.role != INSTITUTION or user.institution_id != institution_id:
        raise RuleError("You can only act on your own institution's projects.", status_code=403)


def _lock(project):
    """Re-read the project row for update so concurrent actions cannot interleave."""
    return Project.objects.select_for_update().get(pk=project.pk)


def institution_can_submit(institution):
    if institution is None:
        return False, "Institution not found."
    if institution.status == "suspended":
        return False, (f"Suspended: {institution.status_reason}" if institution.status_reason
                       else "The institution is suspended.")
    if institution.status != "approved_for_submission":
        return False, "The institution is not approved for submission."
    return True, "Approved for submission."


def _issues_message(issues):
    return " ".join(i["message"] for i in issues)


def _project_ref_for(institution):
    year = timezone.localdate().year
    refs = Project.objects.filter(institution__code__iexact=institution.code).exclude(project_ref="")
    return next_project_ref(list(refs.values("project_ref")), institution.code, year)


def _clearance_from_answers(answers, has_photo):
    q32, q33 = answers.get("q32"), answers.get("q33")
    summary = {"Yes": "yes", "No": "no"}.get(q32, "pending")
    photo = ({"Yes": "yes", "No": "no"}.get(q33, "pending")) if has_photo else "no_photo"
    return summary, photo


_CLIENT_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{7,39}$")


def client_id(model, value):
    """Accept an id generated by the browser (optimistic UI) if it is safe and unused."""
    value = str(value or "")
    if _CLIENT_ID.match(value) and not model._base_manager.filter(pk=value).exists():
        return value
    return None


def _sync_answer_photo(project):
    """q29 mirrors whether a photograph exists, so the shared validation sees it."""
    project.answers = {**(project.answers or {}), "q29": project.photo_url if project.has_photo else ""}


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------
EDITABLE_FIELDS = ("title", "category", "project_type", "summary", "photo_caption", "restrictions", "answers",
                   "declarations", "clearance_reference", "authorising_officer", "authorising_designation")


@transaction.atomic
def create_project(actor, data):
    _require_role(actor, INSTITUTION)
    inst_id = actor.institution_id if actor.role == INSTITUTION else data.get("institution_id")
    institution = Institution.objects.filter(pk=inst_id).first()
    if institution is None:
        raise RuleError("Choose an institution.")
    answers = dict(data.get("answers") or {})
    has_photo = bool(data.get("has_photo"))
    summary_c, photo_c = _clearance_from_answers(answers, has_photo)
    project = Project(id=client_id(Project, data.get("id")) or None, institution=institution, institution_name=institution.name, created_by=actor,
                      title=(data.get("title") or answers.get("q8") or "Untitled project").strip(),
                      category=data.get("category") or answers.get("q13") or "",
                      project_type=data.get("project_type") or answers.get("q13") or "",
                      summary=data.get("summary") or answers.get("q28") or "",
                      photo_caption=data.get("photo_caption") or answers.get("q30") or "",
                      restrictions=data.get("restrictions") or answers.get("q34") or "",
                      clearance_reference=data.get("clearance_reference") or answers.get("q35") or "",
                      authorising_officer=data.get("authorising_officer") or answers.get("q36") or "",
                      authorising_designation=data.get("authorising_designation") or answers.get("q37") or "",
                      declarations=list(data.get("declarations") or [False, False, False]),
                      answers=answers, summary_clearance=summary_c, photo_clearance=photo_c, has_photo=has_photo,
                      photo_url_external=_photo_link_from(data) if has_photo else "",
                      photo_version=1 if has_photo else 0, caption_version=1 if has_photo else 0)
    if not project.id:
        from .models import new_project_id
        project.id = new_project_id()
    project.save()
    record_activity(institution.name, "Institution", f"saved a draft “{project.title}”", "info", project=project)
    if data.get("submit"):
        submit_project(actor, project)
        project.refresh_from_db()
    return project


@transaction.atomic
def submit_project(actor, project):
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    ok, reason = institution_can_submit(project.institution)
    if not ok:
        raise RuleError(reason)
    if not settings_value("submissionOpen"):
        raise RuleError("Submissions are closed by NBTE.")
    t = can_transition(project.status, "submitted", role=INSTITUTION, institution_approved=ok)
    if not t["allowed"]:
        raise RuleError(t["message"])
    _sync_answer_photo(project)
    issues = validate_answers(project.answers, project.declarations)
    if issues:
        raise RuleError(_issues_message(issues), {i["key"]: i["message"] for i in issues})
    old = project.status
    ts = now()
    project.project_ref = project.project_ref or _project_ref_for(project.institution)
    project.status = "submitted"
    project.submitted_at = ts
    project.answers = {**project.answers, "q39": timezone.localdate().isoformat()}
    project.save()
    notify(NBTE_DESK, "New project submitted", f"{project.project_ref} — {project.title} is waiting for a reviewer.",
           "primary", "/assignments")
    record_activity(_actor_name(actor), "Institution", "submitted a project", "primary", old, "submitted", project)
    return project


@transaction.atomic
def update_project_content(actor, project, patch):
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    if project.status not in ("draft", "hold", "submitted", "approved", "under_review", "rejected"):
        raise RuleError("This project cannot be edited in its current status.")
    changes = []
    if "summary" in patch and patch["summary"] != project.summary:
        project.summary_version += 1
        changes.append("summary")
    if "photo_caption" in patch and patch["photo_caption"] != project.photo_caption:
        project.caption_version += 1
        changes.append("caption")
    if "restrictions" in patch and patch["restrictions"] != project.restrictions:
        project.restrictions_version += 1
        changes.append("restrictions")
    for key in EDITABLE_FIELDS:
        if key in patch:
            setattr(project, key, patch[key])
    link = str(patch.get("photo_url") or "")
    if is_external(link) and link != project.photo_url_external:
        _apply_photo_link(project, clean_media_link(link, "image"))
        changes.append("photo")
    _after_public_change(actor, project, changes)
    return project


def _after_public_change(actor, project, changes, old_status=None):
    """Spec D8: an approved project that changes publicly returns to Submitted."""
    old = old_status or project.status
    public_change = any(c in PUBLIC_FIELDS for c in changes)
    if old == "approved" and public_change:
        project.status = "submitted"
        project.approved_snapshot = None
        project.summary_clearance = "no" if project.summary_clearance == "no" else "pending"
    elif old == "submitted" and public_change:
        project.summary_clearance = "pending"
    project.save()
    if old == "approved" and public_change:
        notify(NBTE_DESK, "Approved project changed",
               f"{project.project_ref} returned to Submitted after a change to {', '.join(changes)}.", "warning",
               "/assignments")
    record_activity(_actor_name(actor), "Institution",
                    f"edited {', '.join(changes)}" if public_change else "edited project details",
                    "warning" if public_change else "info", old, project.status, project)


def uploads_allowed(user):
    """NBTE staff always upload into our storage; institutions and industry
    partners only when the Media setting allows it — otherwise they share links."""
    from core import config
    if user.role not in (INSTITUTION, "industry_partner"):
        return True
    return bool(config.get("media.external_uploads", False))


def require_uploads_allowed(user):
    if not uploads_allowed(user):
        raise RuleError("NBTE does not store files from institutions. Host the file yourself "
                        "(Google Drive, Cloudinary, OneDrive …) and paste a public link instead.",
                        status_code=403, code="links_only")


def _photo_link_from(data):
    url = str(data.get("photo_url") or "")
    if url.startswith("/img/"):
        return url
    if is_external(url):
        return clean_media_link(url, "image")
    return ""


def _apply_photo_link(project, url):
    if project.photo:
        project.photo.delete(save=False)
    project.photo_url_external = url
    project.photo_original_name = ""
    if not project.has_photo:
        project.photo_clearance = "pending"
    project.has_photo = True
    project.photo_version = max(1, project.photo_version + 1)
    _sync_answer_photo(project)
    project.answers = {**project.answers, "q33": {"yes": "Yes", "no": "No"}.get(project.photo_clearance, "Pending")}


@transaction.atomic
def set_project_photo_link(actor, project, url, caption=None):
    """Point the photograph (q29) at an image the institution hosts itself."""
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    link = clean_media_link(url, "image")
    old_status = project.status
    _apply_photo_link(project, link)
    changes = ["photo"]
    if caption is not None and caption != project.photo_caption:
        project.photo_caption = caption
        project.caption_version = max(1, project.caption_version + 1)
        changes.append("caption")
    _after_public_change(actor, project, changes, old_status)
    return project


@transaction.atomic
def add_project_document_link(actor, project, url, name):
    from .models import ProjectDocument
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    if project.document_files.count() >= MAX_DOCUMENTS:
        raise RuleError(f"Up to {MAX_DOCUMENTS} supporting documents can be attached.")
    link = clean_media_link(url, "document")
    label = (str(name or "").strip() or link.rsplit("/", 1)[-1] or "Linked document")[:255]
    doc = ProjectDocument.objects.create(project=project, url=link, name=label, uploaded_by=actor)
    record_activity(_actor_name(actor), "Institution", f"linked “{doc.name}”", "info", project=project)
    return doc


@transaction.atomic
def set_project_photo(actor, project, upload, caption=None):
    """Upload or replace the photograph (q29). Re-encoded, stored under media/projects/photos/."""
    from core.uploads import reencode_image, validate_upload
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    require_uploads_allowed(actor)
    validate_upload(upload, "image")
    old_status = project.status
    old_file = project.photo.name if project.photo else ""
    project.photo.save(upload.name, reencode_image(upload), save=False)
    project.photo_original_name = upload.name[:255]
    project.photo_url_external = ""
    was = project.has_photo
    project.has_photo = True
    project.photo_version = max(1, project.photo_version + 1)
    if not was:
        project.photo_clearance = "pending"
    changes = ["photo"]
    if caption is not None and caption != project.photo_caption:
        project.photo_caption = caption
        project.caption_version = max(1, project.caption_version + 1)
        changes.append("caption")
    _sync_answer_photo(project)
    project.answers = {**project.answers, "q33": {"yes": "Yes", "no": "No"}.get(project.photo_clearance, "Pending")}
    _after_public_change(actor, project, changes, old_status)
    if old_file:
        project.photo.storage.delete(old_file)
    return project


@transaction.atomic
def remove_project_photo(actor, project):
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    if not project.has_photo:
        return project
    old_status = project.status
    if project.photo:
        project.photo.delete(save=False)
    project.photo_url_external = ""
    project.has_photo = False
    project.photo_clearance = "no_photo"
    project.photo_version += 1
    _sync_answer_photo(project)
    project.answers = {**project.answers, "q33": "No photo"}
    _after_public_change(actor, project, ["photo"], old_status)
    return project


@transaction.atomic
def resubmit_project(actor, project):
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    t = can_transition(project.status, "under_review", role=INSTITUTION)
    if not t["allowed"]:
        raise RuleError(t["message"])
    _sync_answer_photo(project)
    issues = validate_answers(project.answers, project.declarations)
    if issues:
        raise RuleError(_issues_message(issues))
    project.status = "under_review"
    project.hold_note = project.action_owner = ""
    project.hold_due_at = None
    project.summary_clearance = "no" if project.summary_clearance == "no" else "pending"
    project.save()
    if project.assigned_reviewer:
        notify(REVIEWER, "Project resubmitted", f"{project.project_ref} has been resubmitted and returns to your queue.",
               "warning", "/reviews", recipient=project.assigned_reviewer)
    record_activity(_actor_name(actor), "Institution", "resubmitted a project after Hold", "primary", "Hold",
                    "Under review", project)
    return project


@transaction.atomic
def withdraw_project(actor, project, reason):
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    t = can_transition(project.status, "withdrawn", role=INSTITUTION)
    if not t["allowed"]:
        raise RuleError(t["message"])
    if not (reason or "").strip():
        raise RuleError("A reason is required to withdraw.")
    old = project.status
    project.status = "withdrawn"
    project.withdraw_reason = reason.strip()
    project.save()
    record_activity(_actor_name(actor), "Institution", f"withdrew the project: {reason.strip()}", "warning", old,
                    "withdrawn", project)
    return project


@transaction.atomic
def assign_reviewer(actor, project, reviewer, due_at):
    project = _lock(project)
    _require_role(actor, NBTE_DESK)
    if isinstance(reviewer, str):
        reviewer = User.objects.filter(pk=reviewer).first()
    if reviewer is None or reviewer.role != REVIEWER or not reviewer.is_active:
        raise RuleError("Choose an active committee reviewer.")
    if project.status not in ("submitted", "under_review"):
        raise RuleError("Only Submitted projects can be assigned.")
    if project.status == "under_review" and project.reviews.exists():
        raise RuleError("Reassignment is not allowed after a review has been submitted.")
    due = to_dt(due_at)
    if due is None:
        raise RuleError("Choose a review due date.")
    old = project.status
    project.status = "under_review"
    project.assigned_reviewer = reviewer
    project.assigned_reviewer_name = reviewer.full_name
    project.assigned_at = now()
    project.review_due_at = due
    project.save()
    notify(REVIEWER, "Project assigned", f"{project.project_ref} — {project.title} is due {due:%d %b %Y}.", "warning",
           f"/reviews/{project.id}", recipient=reviewer)
    record_activity(_actor_name(actor), "NBTE Desk", f"assigned {reviewer.full_name}", "info", old, "under_review",
                    project)
    return project


@transaction.atomic
def submit_review(actor, project, data):
    project = _lock(project)
    _require_role(actor, REVIEWER)
    if project.status not in ("under_review", "hold"):
        raise RuleError("A review can only be recorded while the project is under review.")
    if actor.role != SUPERADMIN and project.assigned_reviewer_id != actor.id:
        raise RuleError("Only the assigned reviewer can record a decision on this project.", status_code=403)
    draft = {k: data.get(k) for k in ("checks", "scores", "decision", "reason_codes", "note", "action_owner",
                                      "due_at", "conflict")}
    draft["checks"] = draft["checks"] or {}
    draft["scores"] = draft["scores"] or {}
    draft["reason_codes"] = draft["reason_codes"] or []
    result = validate_review(draft)
    if not result["ok"]:
        raise RuleError(" ".join(result["errors"]))
    total = calculate_score(draft["scores"])
    grade = grade_for_total(total)
    seen = version_snapshot(project)
    rnd = (project.reviews.aggregate(m=Max("round"))["m"] or 0) + 1
    review = Review.objects.create(
        project=project, project_ref=project.project_ref, reviewer=actor, reviewer_name=actor.full_name, round=rnd,
        checks=draft["checks"], scores=draft["scores"], total=total, grade=grade, decision=draft["decision"],
        reason_codes=draft["reason_codes"], note=draft["note"] or "", action_owner=draft["action_owner"] or "",
        due_at=to_dt(draft["due_at"]), conflict=bool(draft["conflict"]), chair=data.get("chair") or "",
        departmental_auth=data.get("departmental_auth") or "", versions_seen=seen)
    old = project.status
    project.status = next_status_for_decision(draft["decision"])
    project.score, project.grade = total, grade
    if draft["decision"] == "approved":
        project.approved_snapshot = seen
        project.hold_note = project.action_owner = ""
        project.hold_due_at = None
    else:
        project.hold_note = draft["note"] or ""
        project.action_owner = draft["action_owner"] or ""
        project.hold_due_at = to_dt(draft["due_at"])
        project.approved_snapshot = None
    project.save()
    inst = project.institution
    if draft["decision"] == "approved":
        notify(ICT_PUBLISHER, "Project approved",
               f"{project.project_ref} passed review and is waiting at the publication gate.", "success",
               f"/publications/{project.id}")
        notify(INSTITUTION, "Project approved",
               f"{project.project_ref} was approved by the committee. It is not public until the gate passes.",
               "success", f"/projects/{project.id}", institution=inst)
    else:
        notify(INSTITUTION, "Action needed: project on Hold" if draft["decision"] == "hold" else "Project rejected",
               f"{project.project_ref} — {draft['note']}", "warning", f"/projects/{project.id}", institution=inst)
    record_activity(actor.full_name, "Reviewer", f"recorded a decision: {draft['decision']}",
                    "success" if draft["decision"] == "approved" else "warning", old, project.status, project)
    return review


@transaction.atomic
def publish_project(actor, project):
    project = _lock(project)
    _require_role(actor, ICT_PUBLISHER)
    if not settings_value("publicationGate"):
        raise RuleError("The publication gate is switched off in settings.")
    gate = evaluate_gate(project)
    if not gate["ok"]:
        raise RuleError(" ".join(gate["reasons"]))
    project.status = "published"
    project.public_slug = project.public_slug or random_slug()
    project.published_at = now()
    project.unpublish_reason = ""
    project.save()
    notify(INSTITUTION, "Project published", f"{project.project_ref} is now live on the public showcase.", "success",
           "/publications", institution=project.institution)
    notify("all", "New project on the showcase", f"{project.title} — {project.institution_name}", "success",
           "/publications", email=False)
    record_activity(_actor_name(actor), "ICT Publisher", "published to the showcase", "success", "Approved",
                    "Published", project)
    try:
        from documents.services import issue_for_event
        issue_for_event("publication_certificate", project, actor)
    except ImportError:  # documents app not wired yet
        pass
    return project


@transaction.atomic
def unpublish_project(actor, project, reason):
    project = _lock(project)
    _require_role(actor, ICT_PUBLISHER)
    if project.status != "published":
        raise RuleError("Only a published project can be unpublished.")
    if not (reason or "").strip():
        raise RuleError("A reason is required to unpublish.")
    project.status = "approved"
    project.unpublish_reason = reason.strip()
    project.save()
    notify(INSTITUTION, "Project unpublished",
           f"{project.project_ref} was removed from the showcase: {reason.strip()}", "warning",
           f"/projects/{project.id}", institution=project.institution)
    record_activity(_actor_name(actor), "ICT Publisher", f"unpublished: {reason.strip()}", "warning", "Published",
                    "Approved", project)
    return project


@transaction.atomic
def request_clearance_update(actor, project, message):
    _require_role(actor, ICT_PUBLISHER)
    if project.status not in ("approved", "published"):
        raise RuleError("A clearance update can only be requested for an approved or published project.")
    note = (message or "").strip() or \
        "Please review the outstanding clearance items so this project can be released."
    notify(INSTITUTION, "Clearance update requested", f"{project.project_ref}: {note}", "warning",
           f"/projects/{project.id}", institution=project.institution)
    record_activity(_actor_name(actor), "ICT Publisher", f"requested a clearance update: {note}", "warning",
                    project=project)
    return project


CLEARANCE_FIELDS = ("summary_clearance", "photo_clearance", "restrictions", "clearance_reference",
                    "authorising_officer", "authorising_designation", "photo_caption")


@transaction.atomic
def update_clearances(actor, project, patch):
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        withdrawing = (patch.get("summary_clearance") not in (None, "yes")) or \
                      (patch.get("photo_clearance") not in (None, "yes"))
        if not withdrawing:
            raise RuleError("Published projects are locked. Ask NBTE to unpublish first.")
    before = {"summary_clearance": project.summary_clearance, "photo_clearance": project.photo_clearance,
              "restrictions": project.restrictions, "status": project.status}
    if patch.get("summary_clearance") not in (None, "yes", "no", "pending"):
        raise RuleError("Summary clearance must be Yes, No or Pending.")
    if patch.get("photo_clearance") not in (None, "yes", "no", "pending", "no_photo"):
        raise RuleError("Photo clearance must be Yes, No, Pending or No photo.")
    for key in CLEARANCE_FIELDS:
        if key in patch and patch[key] is not None:
            setattr(project, key, patch[key])
    project.answers = {
        **(project.answers or {}),
        "q32": {"yes": "Yes", "no": "No"}.get(project.summary_clearance, "Pending"),
        "q33": {"yes": "Yes", "no": "No", "no_photo": "No photo"}.get(project.photo_clearance, "Pending"),
        **({"q34": patch["restrictions"]} if patch.get("restrictions") is not None else {}),
    }
    was_published = before["status"] == "published"
    withdrawn = was_published and (
        (before["summary_clearance"] == "yes" and project.summary_clearance != "yes")
        or (project.has_photo and before["photo_clearance"] == "yes" and project.photo_clearance != "yes"))
    if withdrawn:
        project.status = "approved"
        project.published_at = None
        project.unpublish_reason = "Clearance withdrawn by the institution."
    if patch.get("restrictions") is not None and patch["restrictions"] != before["restrictions"]:
        project.restrictions_version += 1
        if before["status"] == "approved":
            project.status = "submitted"
            project.approved_snapshot = None
    project.save()
    if withdrawn:
        notify(ICT_PUBLISHER, "Clearance withdrawn",
               f"{project.project_ref} was automatically unpublished because a clearance was withdrawn.", "warning",
               f"/publications/{project.id}")
    record_activity(_actor_name(actor), "Institution",
                    "withdrew a clearance; project unpublished" if withdrawn else "updated clearance details",
                    "warning" if withdrawn else "info", before["status"], project.status, project)
    return project


@transaction.atomic
def delete_project(actor, project):
    _require_role(actor)
    ref = project.project_ref or project.title
    for doc in project.document_files.all():
        if doc.file:
            doc.file.delete(save=False)
    if project.photo:
        project.photo.delete(save=False)
    project.delete()
    record_activity(ref, "Administrator", "deleted the project record", "warning")


# ---------------------------------------------------------------------------
# Enquiries
# ---------------------------------------------------------------------------
def next_enquiry_ref(year=None):
    year = year or timezone.localdate().year
    prefix = f"ENQ-{year}-"
    highest = 0
    for ref in Enquiry.objects.filter(reference__startswith=prefix).values_list("reference", flat=True):
        try:
            highest = max(highest, int(ref[len(prefix):]))
        except ValueError:
            continue
    return f"{prefix}{highest + 1:04d}"


@transaction.atomic
def add_enquiry(actor, data):
    """Public / partner / staff enquiry. ``data`` uses the form's camelCase keys (or snake_case)."""
    form = {
        "partnerName": data.get("partnerName", data.get("partner_name", "")),
        "organisation": data.get("organisation", ""),
        "email": data.get("email", ""),
        "phone": data.get("phone", ""),
        "reason": data.get("reason", ""),
        "reasonOther": data.get("reasonOther", data.get("reason_other", "")),
        "message": data.get("message", ""),
        "consent": bool(data.get("consent")),
        "honeypot": data.get("honeypot", ""),
    }
    errors = validate_enquiry(form)
    if errors:
        raise RuleError(" ".join(errors))
    project = None
    if data.get("project_id"):
        project = Project.objects.filter(pk=data["project_id"]).first()
        if actor is None or actor.role == INDUSTRY:
            # The public may only enquire about what is actually on the showcase.
            if project is None or project.status != "published":
                raise RuleError("That project is not on the public showcase.")
    priority = data.get("priority") if data.get("priority") in ("low", "normal", "high") else "normal"
    enquiry = Enquiry.objects.create(
        **({"id": client_id(Enquiry, data.get("id"))} if client_id(Enquiry, data.get("id")) else {}),
        reference=next_enquiry_ref(), project=project, project_ref=project.project_ref if project else "",
        project_title=project.title if project else "", partner=actor if actor and actor.role == INDUSTRY else None,
        partner_name=form["partnerName"].strip(), organisation=form["organisation"].strip(),
        email=form["email"].strip().lower(), phone=str(form["phone"] or "").strip(), reason=form["reason"].strip(),
        reason_other=str(form["reasonOther"] or "").strip(), message=form["message"].strip(),
        consent=form["consent"], priority=priority)
    about = project.title if project else "the showcase"
    notify(IR_OFFICER, "New industry enquiry",
           f"{enquiry.reference} — {enquiry.organisation} ({enquiry.reason}) about {about}.", "primary",
           f"/enquiries/{enquiry.id}")
    notify(SUPERADMIN, "New industry enquiry",
           f"{enquiry.reference} — {enquiry.organisation} ({enquiry.reason}) · awaiting NBTE triage.", "info",
           f"/enquiries/{enquiry.id}", email=False)
    emails.send(f"We received your enquiry {enquiry.reference}", enquiry.email,
                f"Hello {enquiry.partner_name},\n\nThank you. NBTE's Innovation & Research office has received your "
                f"enquiry {enquiry.reference} about {about}. We will be in touch.\n\n— NBTE Innovation & Research")
    record_activity(enquiry.organisation, "Industry partner", "submitted an enquiry", "primary", "", "new")
    return enquiry


def _lock_enquiry(enquiry):
    return Enquiry.objects.select_for_update().get(pk=enquiry.pk)


@transaction.atomic
def route_enquiry(actor, enquiry, institution_id, response_due_at, notes=""):
    enquiry = _lock_enquiry(enquiry)
    _require_role(actor, IR_OFFICER)
    check = can_route_enquiry(enquiry, enquiry.project)
    if not check["allowed"]:
        raise RuleError(check["message"])
    institution = Institution.objects.filter(pk=institution_id).first()
    if institution is None:
        raise RuleError("Choose an institution.")
    due = to_dt(response_due_at)
    if due is None:
        raise RuleError("Choose a response due date.")
    ts = now()
    enquiry.status = "routed"
    enquiry.routed_to = institution.name
    enquiry.routed_to_institution = institution
    enquiry.routed_by = actor.full_name
    enquiry.routed_at = ts
    enquiry.response_due_at = due
    enquiry.ir_notes = notes or enquiry.ir_notes
    enquiry.messages = [*enquiry.messages, {"author": actor.full_name,
                                            "body": f"Routed to {institution.name}. Response due {due:%d %b %Y}.",
                                            "created_at": ts.isoformat()}]
    enquiry.save()
    notify(INSTITUTION, "Industry enquiry routed to you",
           f"{enquiry.reference} — {enquiry.organisation}. Respond by {due:%d %b %Y}.", "primary",
           f"/enquiries/{enquiry.id}", institution=institution)
    record_activity(actor.full_name, "IR Officer", f"routed {enquiry.reference} to {institution.name}", "primary",
                    "new", "routed")
    try:
        from documents.services import issue_for_event
        issue_for_event("enquiry_referral_letter", enquiry, actor)
    except ImportError:
        pass
    return enquiry


@transaction.atomic
def hold_enquiry(actor, enquiry, notes):
    enquiry = _lock_enquiry(enquiry)
    _require_role(actor, IR_OFFICER)
    old = enquiry.status
    enquiry.status = "held"
    enquiry.ir_notes = notes or enquiry.ir_notes
    enquiry.save()
    record_activity(actor.full_name, "IR Officer", f"held {enquiry.reference} for more information", "warning", old,
                    "held")
    return enquiry


@transaction.atomic
def close_enquiry(actor, enquiry, outcome, notes=""):
    enquiry = _lock_enquiry(enquiry)
    _require_role(actor, IR_OFFICER)
    if not outcome:
        raise RuleError("Choose a close outcome.")
    old = enquiry.status
    enquiry.status = "closed"
    enquiry.close_outcome = outcome
    enquiry.ir_notes = notes or enquiry.ir_notes
    enquiry.save()
    record_activity(actor.full_name, "IR Officer", f"closed {enquiry.reference}: {outcome}",
                    "warning" if outcome == "Spam or invalid" else "success", old, "closed")
    return enquiry


@transaction.atomic
def respond_to_enquiry(actor, enquiry, body):
    enquiry = _lock_enquiry(enquiry)
    if actor.role == INSTITUTION:
        if enquiry.routed_to_institution_id != actor.institution_id:
            raise RuleError("This enquiry was not routed to your institution.", status_code=403)
    else:
        _require_role(actor, IR_OFFICER)
    if not (body or "").strip():
        raise RuleError("Add the institution response.")
    old = enquiry.status
    enquiry.status = "responded"
    enquiry.institution_response = body.strip()
    enquiry.messages = [*enquiry.messages, {"author": actor.full_name, "body": body.strip(),
                                            "created_at": now().isoformat()}]
    enquiry.save()
    notify(IR_OFFICER, "Institution responded", f"{enquiry.reference} — {enquiry.routed_to} replied.", "success",
           f"/enquiries/{enquiry.id}")
    record_activity(actor.full_name, "Institution", f"responded to {enquiry.reference}", "success", old, "responded")
    return enquiry


@transaction.atomic
def set_enquiry_status(actor, enquiry, status):
    _require_role(actor, IR_OFFICER)
    if status not in ("new", "held", "routed", "responded", "closed"):
        raise RuleError("Unknown enquiry status.")
    old = enquiry.status
    enquiry.status = status
    enquiry.save()
    record_activity(actor.full_name, "IR Officer", f"moved {enquiry.reference} to {status}", "info", old, status)
    return enquiry


@transaction.atomic
def update_enquiry_notes(actor, enquiry, notes):
    _require_role(actor, IR_OFFICER)
    enquiry.ir_notes = notes or ""
    enquiry.save(update_fields=["ir_notes", "updated_at"])
    return enquiry


# ---------------------------------------------------------------------------
# Supporting documents (q31) — private files under protected_media/projects/documents/
# ---------------------------------------------------------------------------
MAX_DOCUMENTS = 3


@transaction.atomic
def add_project_document(actor, project, upload):
    from core.uploads import validate_upload

    from .models import ProjectDocument
    project = _lock(project)
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    require_uploads_allowed(actor)
    if project.document_files.count() >= MAX_DOCUMENTS:
        raise RuleError(f"Up to {MAX_DOCUMENTS} supporting documents can be attached.")
    validate_upload(upload, "document")
    doc = ProjectDocument(project=project, name=upload.name[:255], size=upload.size,
                          content_type=getattr(upload, "content_type", "") or "", uploaded_by=actor)
    doc.file.save(upload.name, upload, save=False)
    doc.save()
    record_activity(_actor_name(actor), "Institution", f"attached “{doc.name}”", "info", project=project)
    return doc


@transaction.atomic
def delete_project_document(actor, project, doc):
    _require_own_institution(actor, project.institution_id)
    if project.status == "published":
        raise RuleError("Published projects are locked. Ask NBTE to unpublish before editing.")
    if doc.file:
        doc.file.delete(save=False)
    name = doc.name
    doc.delete()
    record_activity(_actor_name(actor), "Institution", f"removed “{name}”", "info", project=project)
