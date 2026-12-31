"""Issue official PDFs: build the spec, render, store privately, register for verification.

Kinds
-----
* ``project_dossier``          the full project record (internal). Watermarked
                               "DRAFT — NOT SUBMITTED" or "PROVISIONAL — NOT YET APPROVED"
                               until the committee approves it.
* ``publication_certificate``  issued automatically when a project is published.
* ``enquiry_referral_letter``  issued automatically when IR routes an enquiry.

Re-issuing a kind for the same subject supersedes the previous copy.
"""
from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from core import audit
from core.errors import RuleError

from . import codes
from .models import IssuedDocument
from .render import render

KIND_LABEL = dict(IssuedDocument._meta.get_field("kind").choices)


def verify_url(token):
    return f"{settings.FRONTEND_URL}/verify/{token}"


def _date():
    return timezone.localdate().strftime("%d %B %Y")


def _fmt(value):
    if isinstance(value, list):
        return ", ".join(map(str, value))
    return str(value or "")


def _dossier(project):
    from portal.rules import PROJECT_QUESTIONS
    answers = project.answers or {}
    steps = {1: "Institution and team", 2: "Research and development stage", 3: "Partnership and uptake",
             4: "Clearance and public release"}
    sections = []
    for step, title in steps.items():
        facts = []
        for q in PROJECT_QUESTIONS:
            if q.get("step") != step or q["type"] in ("declaration",):
                continue
            val = answers.get(q["key"])
            if q["key"] == "q29":
                val = project.photo_original_name or ("Photograph attached" if project.has_photo else "No photograph")
            if q["key"] == "q31":
                val = ", ".join(d.name for d in project.document_files.all()) or "None"
            facts.append((f"Q{q['order']}. {q['label']}", _fmt(val)))
        sections.append({"title": title, "facts": facts})
    sections.insert(0, {"title": "Record", "facts": [
        ("Reference", project.project_ref or "Not yet assigned (draft)"),
        ("Status", project.get_status_display()), ("Institution", project.institution_name),
        ("Category", project.category), ("Submitted", project.submitted_at.strftime("%d %b %Y") if project.submitted_at else "—"),
        ("Review grade", f"{project.grade} ({project.score}/100)" if project.grade else "—"),
    ]})
    if project.status == "draft":
        mark = "DRAFT — NOT SUBMITTED"
    elif project.status in ("approved", "published"):
        mark = ""
    else:
        mark = "PROVISIONAL — NOT YET APPROVED"
    return {
        "kind_label": "Project dossier", "subject": f"Project dossier — {project.title}",
        "reference": project.project_ref or project.id, "sections": sections, "watermark_text": mark,
        "paragraphs": ["CONFIDENTIAL — for NBTE and the submitting institution only. Only the four cleared public "
                       "items (institution, title, summary and cleared photograph) may ever be published."],
        "title": project.title, "institution": project.institution_name,
    }


def _certificate(project):
    return {
        "kind_label": "Publication certificate", "subject": "Certificate of publication",
        "reference": project.project_ref, "title": project.title, "institution": project.institution_name,
        "addressee": [project.institution.desk_officer_name or "The Desk Officer",
                      project.institution.desk_officer_designation or "", project.institution_name],
        "paragraphs": [
            f"This certifies that the project “{project.title}” submitted by {project.institution_name} was "
            f"reviewed by the NBTE Review Committee, cleared for public release by the institution, and "
            f"published on the NBTE TVET Research & Innovation showcase on "
            f"{timezone.localtime(project.published_at).strftime('%d %B %Y')}.",
            "Only the cleared public summary and photograph are shown publicly. Industry enquiries about this "
            "project are received by NBTE's Innovation & Research office and routed to the institution with "
            "the enquirer's consent.",
        ],
        "facts": [("Project", project.title), ("Institution", project.institution_name),
                  ("Category", project.category), ("Review grade", project.grade or "—"),
                  ("Public summary", project.summary)],
        "signer": {"name": "Director, Innovation & Research", "designation": "National Board for Technical Education"},
        "watermark_text": "",
    }


def _referral(enquiry):
    due = timezone.localtime(enquiry.response_due_at).strftime("%d %B %Y") if enquiry.response_due_at else "—"
    inst = enquiry.routed_to_institution
    return {
        "kind_label": "Enquiry referral letter", "subject": f"Industry enquiry {enquiry.reference}",
        "reference": enquiry.reference, "title": enquiry.project_title or "Industry enquiry",
        "institution": enquiry.routed_to,
        "addressee": [inst.desk_officer_name if inst else "The Desk Officer",
                      inst.desk_officer_designation if inst else "", enquiry.routed_to],
        "paragraphs": [
            f"NBTE's Innovation & Research office has received an industry enquiry about your project "
            f"“{enquiry.project_title}” and, with the enquirer's consent, refers it to you.",
            f"Please respond through the portal by {due}. Kindly treat the enquirer's contact details as "
            "confidential and use them only for this enquiry.",
        ],
        "facts": [("Enquiry reference", enquiry.reference), ("Organisation", enquiry.organisation),
                  ("Contact person", enquiry.partner_name), ("E-mail", enquiry.email), ("Telephone", enquiry.phone),
                  ("Reason", enquiry.reason_other if enquiry.reason == "Other" else enquiry.reason),
                  ("Message", enquiry.message), ("Respond by", due)],
        "signer": {"name": enquiry.routed_by or "IR Officer", "designation": "Innovation & Research, NBTE"},
        "watermark_text": "",
    }


BUILDERS = {"project_dossier": ("project", _dossier), "publication_certificate": ("project", _certificate),
            "enquiry_referral_letter": ("enquiry", _referral)}


@transaction.atomic
def issue(kind, subject, actor):
    if kind not in BUILDERS:
        raise RuleError("Unknown document type.")
    subject_type, build = BUILDERS[kind]
    if kind == "publication_certificate" and subject.status != "published":
        raise RuleError("A publication certificate is only issued for a published project.")
    if kind == "enquiry_referral_letter" and not subject.routed_at:
        raise RuleError("A referral letter is only issued once the enquiry is routed.")
    info = build(subject)
    token, short = codes.new_token(), codes.new_short_code()
    while IssuedDocument.objects.filter(short_code=short).exists():
        short = codes.new_short_code()
    mark = info.pop("watermark_text", "")
    spec = {**info, "date": _date(), "qr_url": verify_url(token), "short_code": short, "provisional": bool(mark),
            "watermark": {"text": mark}, "verify_note": f"Verify this document at {settings.FRONTEND_URL}/verify "
                                                         f"with code {short}, or scan the QR code.",
            "provisional_banner": "This copy is not an approved record." if mark else ""}
    pdf = render(spec)
    IssuedDocument.objects.filter(kind=kind, subject_id=subject.pk, status="valid").update(status="superseded")
    doc = IssuedDocument(kind=kind, subject_type=subject_type, subject_id=subject.pk, title=info["title"][:300],
                         reference=str(info.get("reference") or "")[:60],
                         institution_name=(info.get("institution") or "")[:200], token=token, short_code=short,
                         digest=codes.digest({"kind": kind, "subject": subject.pk, "facts": spec.get("facts"),
                                              "sections": spec.get("sections")}),
                         watermark=mark, issued_by=actor if getattr(actor, "pk", None) else None)
    doc.file.save(f"{kind}.pdf", ContentFile(pdf), save=False)
    doc.save()
    audit.log("document_issue", doc, actor=actor, note=f"{KIND_LABEL[kind]} {short}")
    return doc


def issue_for_event(kind, subject, actor):
    """Called from workflow services; a document failure never blocks the workflow."""
    import logging
    try:
        return issue(kind, subject, actor)
    except Exception:  # pragma: no cover
        logging.getLogger(__name__).exception("Could not issue %s for %s", kind, subject.pk)
        return None


def public_card(doc):
    return {"status": doc.status, "kind": doc.kind, "kind_label": doc.get_kind_display(), "title": doc.title,
            "reference": doc.reference, "institution": doc.institution_name, "short_code": doc.short_code,
            "issued_at": doc.issued_at.isoformat(), "revoked_reason": doc.revoked_reason if doc.status == "revoked" else ""}
