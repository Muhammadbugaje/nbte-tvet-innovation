"""Business rules — a line-for-line port of ``src/rules/*.ts``.

Each function accepts plain dicts *or* model instances (``g()`` reads either),
so the same rules run in tests, in services and in serializers.
"""
import json
from pathlib import Path

INSTRUMENT = json.loads((Path(__file__).with_name("instrument.json")).read_text())
PROJECT_QUESTIONS = INSTRUMENT["PROJECT_QUESTIONS"]
REVIEW_CHECKS = INSTRUMENT["REVIEW_CHECKS"]
REVIEW_CRITERIA = INSTRUMENT["REVIEW_CRITERIA"]
REVIEW_REASON_CODES = INSTRUMENT["REVIEW_REASON_CODES"]
CLOSE_OUTCOMES = INSTRUMENT["CLOSE_OUTCOMES"]


def g(obj, key, default=None):
    if obj is None:
        return default
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)
