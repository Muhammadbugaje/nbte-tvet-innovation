"""Workflow services — the server-side authority for every state change."""
from .models import Activity


def record_activity(actor, role, action, tone="info", old_value="", new_value="", project=None):
    return Activity.objects.create(actor=actor, role=role, action=action, tone=tone,
                                   old_value=old_value or "", new_value=new_value or "", project=project)
