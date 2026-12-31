import pytest
from django.core import mail

from core.errors import RuleError
from core.models import AuditLogEntry
from portal import services as s
from portal.models import Activity, Enquiry, Notification
from portal.tests.conftest import REVIEW_OK

pytestmark = pytest.mark.django_db


def to_published(w):
    p = w.draft()
    s.submit_project(w.u["inst"], p)
    s.assign_reviewer(w.u["desk"], p, w.u["reviewer"], "2027-01-15")
    s.submit_review(w.u["reviewer"], p, REVIEW_OK)
    s.publish_project(w.u["ict"], p)
    p.refresh_from_db()
    return p


def test_full_flow_draft_to_published_to_enquiry_routed(world):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    p.refresh_from_db()
    assert p.status == "submitted" and p.project_ref.startswith("NBTE/FPB/")
    assert p.answers["q39"]
    assert Notification.objects.filter(audience="nbte_desk_officer", title="New project submitted").exists()

    s.assign_reviewer(world.u["desk"], p, world.u["reviewer"], "2027-01-15")
    p.refresh_from_db()
    assert p.status == "under_review" and p.assigned_reviewer_id == world.u["reviewer"].id

    review = s.submit_review(world.u["reviewer"], p, REVIEW_OK)
    p.refresh_from_db()
    assert review.total == 80 and review.grade == "A" and review.round == 1
    assert p.status == "approved" and p.approved_snapshot["summary_version"] == p.summary_version

    s.publish_project(world.u["ict"], p)
    p.refresh_from_db()
    assert p.status == "published" and p.public_slug.startswith("p-") and p.published_at

    e = s.add_enquiry(None, {"project_id": p.id, "partnerName": "Ada Obi", "organisation": "AgroVet",
                             "email": "ada@agrovet.ng", "reason": "Partnership", "consent": True,
                             "message": "We would like to discuss a pilot in Bauchi State."})
    assert e.reference.startswith("ENQ-") and e.status == "new"
    s.route_enquiry(world.u["ir"], e, world.inst.id, "2027-01-20", "")
    e.refresh_from_db()
    assert e.status == "routed" and e.routed_to_institution_id == world.inst.id
    s.respond_to_enquiry(world.u["inst"], e, "We are glad to meet next week.")
    e.refresh_from_db()
    assert e.status == "responded" and len(e.messages) == 2
    s.close_enquiry(world.u["ir"], e, "Partnership started")
    e.refresh_from_db()
    assert e.status == "closed"
    assert Activity.objects.filter(project=p).count() >= 4


def test_editing_summary_after_approval_requires_rereview(world):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    s.assign_reviewer(world.u["desk"], p, world.u["reviewer"], "2027-01-15")
    s.submit_review(world.u["reviewer"], p, REVIEW_OK)
    p.refresh_from_db()
    assert p.status == "approved"
    s.update_project_content(world.u["inst"], p, {"summary": "A changed summary after approval."})
    p.refresh_from_db()
    assert p.status == "submitted"
    assert p.approved_snapshot is None
    assert p.summary_clearance == "pending"
    with pytest.raises(RuleError):
        s.publish_project(world.u["ict"], p)


def test_published_project_is_locked(world):
    p = to_published(world)
    with pytest.raises(RuleError, match="locked"):
        s.update_project_content(world.u["inst"], p, {"summary": "Sneaky edit"})


def test_withdrawn_clearance_unpublishes(world):
    p = to_published(world)
    s.update_clearances(world.u["inst"], p, {"summary_clearance": "no"})
    p.refresh_from_db()
    assert p.status == "approved" and p.published_at is None
    assert "withdrawn" in p.unpublish_reason


def test_unpublish_needs_reason(world):
    p = to_published(world)
    with pytest.raises(RuleError):
        s.unpublish_project(world.u["ict"], p, "  ")
    s.unpublish_project(world.u["ict"], p, "Factual error")
    p.refresh_from_db()
    assert p.status == "approved"


def test_only_assigned_reviewer_can_review(world):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    s.assign_reviewer(world.u["desk"], p, world.u["reviewer"], "2027-01-15")
    with pytest.raises(RuleError, match="assigned"):
        s.submit_review(world.u["reviewer2"], p, REVIEW_OK)


def test_institution_cannot_submit_another_institutions_project(world):
    p = world.draft()
    with pytest.raises(RuleError):
        s.submit_project(world.u["other_inst"], p)


def test_wrong_roles_refused(world):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    with pytest.raises(RuleError):
        s.assign_reviewer(world.u["ict"], p, world.u["reviewer"], "2027-01-15")
    s.assign_reviewer(world.u["desk"], p, world.u["reviewer"], "2027-01-15")
    s.submit_review(world.u["reviewer"], p, REVIEW_OK)
    with pytest.raises(RuleError):
        s.publish_project(world.u["reviewer"], p)


def test_incomplete_draft_cannot_submit(world):
    p = world.draft(answers={"q8": "Only a title"})
    with pytest.raises(RuleError, match="required"):
        s.submit_project(world.u["inst"], p)


def test_suspended_institution_cannot_submit(world):
    world.inst.status = "suspended"
    world.inst.status_reason = "Audit"
    world.inst.save()
    with pytest.raises(RuleError, match="Suspended"):
        s.submit_project(world.u["inst"], world.draft())


def test_hold_then_resubmit(world):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    s.assign_reviewer(world.u["desk"], p, world.u["reviewer"], "2027-01-15")
    s.submit_review(world.u["reviewer"], p, {**REVIEW_OK, "decision": "hold", "reason_codes": ["Missing information"],
                                            "note": "Add test data", "action_owner": "Lead", "due_at": "2027-02-01"})
    p.refresh_from_db()
    assert p.status == "hold" and p.hold_note == "Add test data"
    s.resubmit_project(world.u["inst"], p)
    p.refresh_from_db()
    assert p.status == "under_review" and p.hold_note == ""


def test_enquiry_validation_and_notifies_ir(world):
    with pytest.raises(RuleError):
        s.add_enquiry(None, {"partnerName": "", "email": "x", "message": "short", "consent": False})
    p = to_published(world)
    s.add_enquiry(None, {"project_id": p.id, "partnerName": "Ada", "organisation": "AgroVet",
                         "email": "ada@agrovet.ng", "reason": "Funding", "consent": True,
                         "message": "We would like to fund a pilot for this unit."})
    n = Notification.objects.filter(audience="ir_officer").first()
    assert "Funding" in n.body
    assert any("ir@nbte.gov.ng" in m.to for m in mail.outbox)


def test_institution_notifications_are_scoped(world):
    p = to_published(world)
    n = Notification.objects.filter(title="Project published", audience="institution_desk_officer").first()
    assert n.institution_id == world.inst.id


def test_actions_are_audited(world):
    p = world.draft()
    s.submit_project(world.u["inst"], p)
    assert AuditLogEntry.objects.filter(model_label="portal.Project", object_pk=p.id, action="update").exists()
