"""Serializers that emit the exact record shapes of ``src/store/portalStore.ts``."""
from django.utils import timezone
from django.utils.timesince import timesince
from rest_framework import serializers

from .models import (Activity, Category, Enquiry, Institution, Notification, Project, RequestType, Review, Rule)


def _iso(value):
    return value.isoformat() if value else None


def _strip_empty(data, keys):
    for k in keys:
        if data.get(k) in (None, ""):
            data.pop(k, None)
    return data


class InstitutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Institution
        fields = ["id", "code", "name", "state", "zone", "category", "ownership", "status", "portal_enabled",
                  "status_reason", "hub_status", "hub_support", "desk_officer_name", "desk_officer_designation",
                  "desk_officer_email", "desk_officer_phone", "created_at"]
        read_only_fields = ["created_at"]
        extra_kwargs = {"id": {"required": False}}

    def to_representation(self, instance):
        return _strip_empty(super().to_representation(instance), ["status_reason", "hub_support"])


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "code", "name", "description", "tone", "active", "created_at"]
        read_only_fields = ["created_at"]
        extra_kwargs = {"id": {"required": False}}


class RequestTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RequestType
        fields = ["id", "code", "name", "description", "group", "sla_days", "requires_approval", "active", "created_at"]
        read_only_fields = ["created_at"]
        extra_kwargs = {"id": {"required": False}}


class RuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rule
        fields = ["id", "code", "name", "description", "module", "severity", "enabled", "created_at"]
        read_only_fields = ["created_at"]
        extra_kwargs = {"id": {"required": False}}


OPTIONAL_PROJECT = ["score", "grade", "assigned_reviewer_id", "assigned_reviewer_name", "assigned_at", "review_due_at",
                    "hold_note", "action_owner", "hold_due_at", "public_slug", "published_at", "unpublish_reason",
                    "withdraw_reason", "submitted_at"]


def project_record(p, *, viewer=None, public_only=False, show_scores=True):
    """ProjectRecord for the store. ``public_only`` blanks everything beyond the public items."""
    docs = [{"id": d.id, "name": d.name, "size": d.size, "type": d.content_type, "has_file": bool(d.file), "is_link": bool(d.url)}
            for d in p.document_files.all()]
    data = {
        "id": p.id, "project_ref": p.project_ref, "institution_id": p.institution_id,
        "institution_name": p.institution_name, "title": p.title, "category": p.category,
        "project_type": p.project_type, "status": p.status, "summary": p.summary,
        "summary_clearance": p.summary_clearance, "photo_clearance": p.photo_clearance, "has_photo": p.has_photo,
        "photo_url": p.photo_url, "photo_caption": p.photo_caption, "photo_original_name": p.photo_original_name,
        "restrictions": p.restrictions, "declarations": p.declarations or [],
        "clearance_reference": p.clearance_reference, "authorising_officer": p.authorising_officer,
        "authorising_designation": p.authorising_designation, "documents": docs, "answers": p.answers or {},
        "summary_version": p.summary_version, "photo_version": p.photo_version, "caption_version": p.caption_version,
        "restrictions_version": p.restrictions_version, "approved_snapshot": p.approved_snapshot,
        "score": p.score, "grade": p.grade, "assigned_reviewer_id": p.assigned_reviewer_id,
        "assigned_reviewer_name": p.assigned_reviewer_name, "assigned_at": _iso(p.assigned_at),
        "review_due_at": _iso(p.review_due_at), "hold_note": p.hold_note, "action_owner": p.action_owner,
        "hold_due_at": _iso(p.hold_due_at), "public_slug": p.public_slug, "published_at": _iso(p.published_at),
        "unpublish_reason": p.unpublish_reason, "withdraw_reason": p.withdraw_reason,
        "submitted_at": _iso(p.submitted_at), "created_at": _iso(p.created_at), "updated_at": _iso(p.updated_at),
    }
    if not show_scores:
        data["score"] = data["grade"] = None
    if public_only:
        data.update({"project_ref": "", "answers": {}, "documents": [], "clearance_reference": "",
                     "authorising_officer": "", "authorising_designation": "", "approved_snapshot": None,
                     "score": None, "grade": None, "assigned_reviewer_id": None, "assigned_reviewer_name": "",
                     "hold_note": "", "action_owner": "", "photo_original_name": "", "restrictions": ""})
    return _strip_empty(data, OPTIONAL_PROJECT)


def review_record(r, show_scores=True):
    data = {
        "id": r.id, "project_id": r.project_id, "project_ref": r.project_ref, "reviewer_id": r.reviewer_id,
        "reviewer": r.reviewer_name, "round": r.round, "checks": r.checks, "scores": r.scores if show_scores else {},
        "total": r.total if show_scores else 0, "grade": (r.grade or None) if show_scores else None,
        "decision": r.decision, "reason_codes": r.reason_codes, "note": r.note, "action_owner": r.action_owner,
        "due_at": _iso(r.due_at), "conflict": r.conflict, "chair": r.chair, "departmental_auth": r.departmental_auth,
        "versions_seen": r.versions_seen, "created_at": _iso(r.created_at),
    }
    return _strip_empty(data, ["action_owner", "due_at", "chair", "departmental_auth"])


def enquiry_record(e):
    data = {
        "id": e.id, "reference": e.reference, "project_id": e.project_id, "project_ref": e.project_ref,
        "project_title": e.project_title, "partner_name": e.partner_name, "organisation": e.organisation,
        "email": e.email, "phone": e.phone, "reason": e.reason, "reason_other": e.reason_other,
        "message": e.message, "consent": e.consent, "status": e.status, "priority": e.priority,
        "created_at": _iso(e.created_at), "routed_to": e.routed_to, "routed_to_id": e.routed_to_institution_id,
        "routed_by": e.routed_by, "routed_at": _iso(e.routed_at), "response_due_at": _iso(e.response_due_at),
        "institution_response": e.institution_response, "close_outcome": e.close_outcome, "ir_notes": e.ir_notes,
        "messages": e.messages or [],
        "attachments": [{"id": a.id, "name": a.name, "size": a.size, "type": a.content_type, "is_link": bool(a.url)}
                        for a in e.attachments.all()],
    }
    return _strip_empty(data, ["project_id", "project_ref", "project_title", "reason", "reason_other", "routed_to",
                               "routed_to_id", "routed_by", "routed_at", "response_due_at", "institution_response",
                               "close_outcome"])


def notification_record(n):
    data = {"id": n.id, "audience": n.audience, "title": n.title, "body": n.body, "link": n.link, "tone": n.tone,
            "created_at": _iso(n.created_at), "read_by": n.read_by or []}
    return _strip_empty(data, ["link"])


def activity_record(a):
    when = a.created_at or timezone.now()
    data = {"id": a.id, "actor": a.actor, "role": a.role, "action": a.action, "old_value": a.old_value,
            "new_value": a.new_value, "project_id": a.project_id, "created_at": _iso(when), "tone": a.tone,
            "time": "Just now" if (timezone.now() - when).total_seconds() < 60 else f"{timesince(when).split(',')[0]} ago"}
    return _strip_empty(data, ["role", "old_value", "new_value", "project_id"])
