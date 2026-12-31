import pytest

from portal.models import Institution, Project
from portal.rules import PROJECT_QUESTIONS


def complete_answers(**over):
    answers = {}
    for q in PROJECT_QUESTIONS:
        if q["type"] in ("auto", "declaration", "file"):
            continue
        if q["type"] in ("select", "multiselect"):
            answers[q["key"]] = q["options"][0] if q.get("options") else "x"
        else:
            answers[q["key"]] = f"Answer for {q['key']}"
    answers.update({"q12": "lead@fpb.edu.ng", "q22": "None", "q29": "", "q32": "Yes", "q33": "No photo",
                    "q34": "None", "q28": "A cleared public summary of the project."})
    answers.update(over)
    return {k: v for k, v in answers.items() if k not in ("q23", "q24")}


@pytest.fixture
def world(db, make_user):
    inst = Institution.objects.create(id="inst-fpb", code="FPB", name="Federal Polytechnic Bauchi", state="Bauchi",
                                      zone="North East", category="Federal Polytechnic", ownership="Federal",
                                      status="approved_for_submission", portal_enabled=True)
    other = Institution.objects.create(id="inst-kd", code="KDP", name="Kaduna Polytechnic", state="Kaduna",
                                       zone="North West", category="State Polytechnic", ownership="State",
                                       status="approved_for_submission", portal_enabled=True)
    users = {
        "admin": make_user("superadmin", email="admin@nbte.gov.ng"),
        "desk": make_user("nbte_desk_officer", email="desk@nbte.gov.ng"),
        "ir": make_user("ir_officer", email="ir@nbte.gov.ng"),
        "reviewer": make_user("review_committee", email="review@nbte.gov.ng", full_name="Dr Fatima Bello"),
        "reviewer2": make_user("review_committee", email="review2@nbte.gov.ng"),
        "ict": make_user("ict_publisher", email="ict@nbte.gov.ng"),
        "inst": make_user("institution_desk_officer", email="inst@fpb.edu.ng", institution=inst),
        "other_inst": make_user("institution_desk_officer", email="inst@kdp.edu.ng", institution=other),
        "partner": make_user("industry_partner", email="ada@agrovet.ng", organisation="AgroVet"),
    }

    class W:
        pass
    w = W()
    w.inst, w.other, w.u = inst, other, users

    def draft(**over):
        fields = dict(institution=inst, institution_name=inst.name, title="Solar Water Purifier",
                      category="Innovation or prototype", project_type="Innovation or prototype",
                      summary="A cleared public summary of the project.", answers=complete_answers(),
                      declarations=[True, True, True], restrictions="None", summary_clearance="yes",
                      photo_clearance="no_photo", has_photo=False, photo_version=0, caption_version=0,
                      created_by=users["inst"])
        fields.update(over)
        return Project.objects.create(**fields)
    w.draft = draft
    return w


REVIEW_OK = {
    "checks": {f"c{i}": {"answer": "yes"} for i in range(1, 11)},
    "scores": {f"s{i}": 8 for i in range(1, 11)},
    "decision": "approved", "reason_codes": ["Checks satisfactory"], "note": "", "conflict": True,
}
