"""Port of scripts/test-rules.ts — same inputs, same expectations, on the server."""
import datetime as dt
import json

import pytest

from portal.rules.enquiry import can_route_enquiry, days_overdue, needs_follow_up
from portal.rules.project_ref import (make_project_ref, next_project_ref, next_serial, parse_project_ref,
                                      validate_ref_parts)
from portal.rules.publication import (approved_version_current, evaluate_gate, get_public_project,
                                      public_content_changed)
from portal.rules.review import (calculate_score, can_approve_review, grade_for_total, scoring_complete,
                                 validate_review)
from portal.rules.transitions import can_transition, is_editable_by_institution, next_status_for_decision
from portal.rules.validation import none_exclusive_error, validate_answers, validate_enquiry


def gate_project(**over):
    p = dict(status="approved", summary_clearance="yes", photo_clearance="yes", has_photo=True,
             photo_url="data:image/jpeg;base64,abc", photo_caption="A field demonstration",
             summary="A cleared public summary.", restrictions="None", declarations=[True, True, True],
             summary_version=2, photo_version=2, caption_version=2, restrictions_version=1,
             approved_snapshot=dict(summary_version=2, photo_version=2, caption_version=2,
                                    restrictions_version=1, photo_present=True))
    p.update(over)
    return p


# --- Project references ------------------------------------------------------
def test_formats_ref():
    assert make_project_ref("fpb", 2026, 7) == "NBTE/FPB/2026/0007"


def test_round_trips_ref():
    r = parse_project_ref("NBTE/FPB/2026/0007")
    assert (r["code"], r["serial"]) == ("FPB", 7)


def test_rejects_malformed_refs():
    assert parse_project_ref("FPB/2026/1") is None
    assert parse_project_ref("NBTE/TOOLONGCODE/2026/1") is None


def test_validates_parts():
    assert validate_ref_parts(code="FPB", year=2026, serial=1) == []
    assert len(validate_ref_parts(code="", year=1999, serial=0)) >= 3


def test_next_serial_numeric():
    rows = [{"project_ref": "NBTE/FPB/2026/0002"}, {"project_ref": "NBTE/FPB/2026/0010"},
            {"project_ref": "NBTE/FPB/2026/0009"}]
    assert next_serial(rows, "FPB", 2026) == 11


def test_serials_past_9999():
    assert next_project_ref([{"project_ref": "NBTE/FPB/2026/9999"}], "FPB", 2026) == "NBTE/FPB/2026/10000"


def test_drafts_do_not_consume_serial():
    rows = [{"project_ref": "", "status": "draft"}, {"project_ref": "NBTE/FPB/2026/0004", "status": "withdrawn"}]
    assert next_serial(rows, "FPB", 2026) == 5


def test_codes_isolated_case_insensitive():
    rows = [{"project_ref": "NBTE/FPB/2026/0008"}, {"project_ref": "NBTE/FPTK/2026/0002"}]
    assert next_serial(rows, "fptk", 2026) == 3
    assert next_serial(rows, "FPB", 2026) == 9


# --- Publication gate ------------------------------------------------------------
def test_gate_passes_all_six():
    r = evaluate_gate(gate_project())
    assert r["ok"] is True and r["reasons"] == [] and len(r["checks"]) == 6


def test_gate_returns_every_failure():
    r = evaluate_gate(gate_project(status="submitted", summary_clearance="pending", restrictions=""))
    assert r["ok"] is False
    assert len([c for c in r["checks"] if not c["passed"]]) == 3
    assert len(r["reasons"]) == 3


def test_gate_blocks_pending_photo():
    r = evaluate_gate(gate_project(photo_clearance="pending"))
    assert r["ok"] is False
    assert any("Photo clearance must be Yes" in x for x in r["reasons"])


def test_gate_no_photo_only_with_no_photo_clearance():
    no_photo = gate_project(has_photo=False, photo_url="", photo_clearance="no_photo", photo_version=1,
                            caption_version=1,
                            approved_snapshot=dict(summary_version=2, photo_version=1, caption_version=1,
                                                   restrictions_version=1, photo_present=False))
    assert evaluate_gate(no_photo)["ok"] is True
    assert evaluate_gate({**no_photo, "photo_clearance": "yes"})["ok"] is False


def test_gate_blocks_missing_declarations():
    assert evaluate_gate(gate_project(declarations=[True, False, True]))["ok"] is False
    assert evaluate_gate(gate_project(declarations=None))["ok"] is False


def test_gate_blocks_stale_version():
    assert evaluate_gate(gate_project(summary_version=3))["ok"] is False
    assert approved_version_current(gate_project(summary_version=3)) is False


def test_detects_content_changes():
    before = {**gate_project(), "summary": "Before", "photo_url": "a", "photo_caption": "Before caption",
              "restrictions": "None", "has_photo": True}
    assert public_content_changed(before, dict(before)) is False
    assert public_content_changed(before, {**before, "summary": "After"}) is True
    assert public_content_changed(before, {**before, "photo_url": "b"}) is True
    assert public_content_changed(before, {**before, "restrictions": "Water only"}) is True


# --- Public projection -----------------------------------------------------------
def test_projection_exactly_four_items():
    view = get_public_project({**gate_project(status="published"), "id": "proj-1",
                               "institution_name": "Federal Polytechnic Bauchi", "title": "Solar water purifier",
                               "public_slug": "cleared-innovation", "category": "Innovation or prototype",
                               "project_ref": "NBTE/FPB/2026/0001", "assigned_reviewer_name": "Dr Secret Reviewer",
                               "scores": {"total": 87}})
    assert view
    assert sorted(view) == ["category", "id", "institution", "photo", "slug", "summary", "title"]
    assert view["title"] == "Solar water purifier"
    s = json.dumps(view)
    assert "NBTE/FPB" not in s and "Secret" not in s and "87" not in s


def test_projection_null_unless_published_and_cleared():
    base = {**gate_project(), "id": "proj-1", "institution_name": "FPB", "title": "T", "category": "x"}
    assert get_public_project(base) is None
    assert get_public_project({**base, "status": "published", "summary_clearance": "pending"}) is None
    assert get_public_project({**base, "status": "published", "photo_clearance": "pending"}) is None


# --- Transitions -------------------------------------------------------------------
def ok(*a, **k):
    return can_transition(*a, **k)["allowed"]


def test_transitions_happy_path():
    assert ok("draft", "submitted", role="institution_desk_officer", institution_approved=True)
    assert ok("submitted", "under_review", role="nbte_desk_officer")
    assert ok("under_review", "approved", role="review_committee", checks_approvable=True)
    assert ok("approved", "published", role="ict_publisher", gate_passes=True)


def test_transitions_refuse_illegal_and_wrong_roles():
    assert not ok("draft", "published", role="superadmin", gate_passes=True)
    assert not ok("submitted", "under_review", role="review_committee")
    assert not ok("approved", "published", role="nbte_desk_officer", gate_passes=True)
    assert not ok("under_review", "approved", role="review_committee", checks_approvable=False)


def test_transitions_need_gate_reason_and_approved_institution():
    assert not ok("approved", "published", role="ict_publisher", gate_passes=False)
    assert not ok("published", "approved", role="ict_publisher", reason_given=False)
    assert not ok("draft", "submitted", role="institution_desk_officer", institution_approved=False)
    assert not ok("under_review", "hold", role="review_committee", reason_given=False)


def test_decisions_and_editability():
    assert next_status_for_decision("approved") == "approved"
    assert next_status_for_decision("hold") == "hold"
    assert next_status_for_decision("reject") == "rejected"
    assert is_editable_by_institution("draft") and is_editable_by_institution("hold")
    assert not is_editable_by_institution("published")


# --- Review instrument -------------------------------------------------------------
def all_checks(answer="yes"):
    return {f"c{i}": {"answer": answer} for i in range(1, 11)}


def test_score_and_grade():
    scores = {f"s{i}": 8 for i in range(1, 11)}
    assert calculate_score(scores) == 80
    assert [grade_for_total(x) for x in (80, 79, 59, 0)] == ["A", "B", "C", "D"]
    assert scoring_complete(scores) is True
    assert scoring_complete({"s1": 5}) is False


def test_approval_blocked_by_no():
    c = all_checks()
    assert can_approve_review(c)
    assert not can_approve_review({**c, "c7": {"answer": "no"}})
    assert not can_approve_review({**c, "c8": {"answer": "no"}})
    assert can_approve_review({**c, "c8": {"answer": "no"}}, ["Clearance pending"])
    assert can_approve_review({**c, "c10": {"answer": "no"}}, ["Restricted content"])


REVIEW_BASE = dict(checks=all_checks(), scores={}, decision="approved", reason_codes=["Checks satisfactory"],
                   note="", conflict=True)


def test_na_needs_reason():
    assert validate_review(REVIEW_BASE)["ok"]
    na = validate_review({**REVIEW_BASE, "checks": {**all_checks(), "c9": {"answer": "na"}}})
    assert not na["ok"] and any("needs a reason" in e for e in na["errors"])
    assert validate_review({**REVIEW_BASE, "checks": {**all_checks(), "c9": {"answer": "na", "reason": "No photo"}}})["ok"]


def test_hold_needs_note_owner_due():
    r = validate_review({**REVIEW_BASE, "decision": "hold", "reason_codes": ["Clarification needed"]})
    assert not r["ok"]
    assert any("action owner" in e for e in r["errors"])
    assert any("due date" in e for e in r["errors"])


def test_refuses_approval_with_blocking_no():
    r = validate_review({**REVIEW_BASE, "checks": {**all_checks(), "c4": {"answer": "no"}}})
    assert not r["ok"] and any("Approved is blocked" in e for e in r["errors"])


# --- Answer validation ---------------------------------------------------------------
def test_none_stands_alone():
    assert none_exclusive_error(["None identified", "Certification"], "None identified")
    assert none_exclusive_error(["None identified"], "None identified") is None
    assert none_exclusive_error(["Certification", "Testing"], "None identified") is None


def test_photo_clearance_matches_upload():
    assert any(i["key"] == "q33" for i in validate_answers({"q29": "", "q33": "Yes"}, [True] * 3))
    assert any(i["key"] == "q33" for i in validate_answers({"q29": "data:x", "q33": "No photo"}, [True] * 3))


def test_q30_required_only_with_photo():
    assert not any(i["key"] == "q30" for i in validate_answers({"q29": "", "q30": ""}, [True] * 3))
    assert any(i["key"] == "q30" for i in validate_answers({"q29": "x", "q30": ""}, [True] * 3))


def test_three_declarations_required():
    assert any(i["key"] == "q38" for i in validate_answers({}, [True, True, False]))
    assert not any(i["key"] == "q38" for i in validate_answers({}, [True, True, True]))


# --- Enquiries -------------------------------------------------------------------------
VALID_ENQ = dict(partnerName="Ada Obi", organisation="AgroVet", email="ada@agrovet.ng", reason="Partnership",
                 message="We would like to discuss a pilot in Bauchi State.", consent=True)


def test_enquiry_validation():
    assert validate_enquiry(VALID_ENQ) == []
    assert any("Consent" in e for e in validate_enquiry({**VALID_ENQ, "consent": False}))
    assert any("email" in e for e in validate_enquiry({**VALID_ENQ, "email": "nope"}))
    assert validate_enquiry({**VALID_ENQ, "honeypot": "bot"})
    assert any("reason" in e for e in validate_enquiry({**VALID_ENQ, "reason": ""}))
    assert any("State your reason" in e for e in validate_enquiry({**VALID_ENQ, "reason": "Other", "reasonOther": ""}))
    assert validate_enquiry({**VALID_ENQ, "reason": "Other", "reasonOther": "Pilot scaling"}) == []


def test_routing_rules():
    e = {"consent": True, "status": "new"}
    pub = {"status": "published"}
    assert can_route_enquiry(e, pub)["allowed"]
    assert not can_route_enquiry({**e, "consent": False}, pub)["allowed"]
    assert not can_route_enquiry(e, {"status": "approved"})["allowed"]
    assert not can_route_enquiry({**e, "status": "routed"}, pub)["allowed"]
    assert not can_route_enquiry({**e, "status": "closed"}, pub)["allowed"]
    assert not can_route_enquiry(e, None)["allowed"]


def test_follow_up_after_three_days():
    now = dt.datetime(2026, 5, 20, 12, tzinfo=dt.timezone.utc)
    assert not needs_follow_up({"status": "routed", "routed_at": "2026-05-18T12:00:00Z"}, now)
    assert needs_follow_up({"status": "routed", "routed_at": "2026-05-17T12:00:00Z"}, now)
    assert days_overdue("2026-05-15T12:00:00Z", now) == 5
