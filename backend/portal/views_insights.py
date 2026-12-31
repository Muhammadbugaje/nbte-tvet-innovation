"""Dashboard statistics, global search and per-list Excel exports — all scoped."""
import io

from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.models import SUPERADMIN

from . import scoping
from .models import STATUS_CHOICES


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard(request):
    user = request.user
    projects = scoping.projects_for(user)
    now = timezone.now()
    by_status = {s: 0 for s, _ in STATUS_CHOICES}
    for row in projects.values("status").annotate(n=Count("id")):
        by_status[row["status"]] = row["n"]
    enquiries = scoping.enquiries_for(user)
    return Response({
        "projects": {"total": projects.count(), "by_status": by_status},
        "by_zone": list(projects.values("institution__zone").annotate(n=Count("id")).order_by("-n")),
        "by_category": list(projects.values("category").annotate(n=Count("id")).order_by("-n")),
        "review_backlog": projects.filter(status__in=["submitted", "under_review"]).count(),
        "overdue_reviews": projects.filter(status="under_review", review_due_at__lt=now).count(),
        "overdue_holds": projects.filter(status="hold", hold_due_at__lt=now).count(),
        "enquiries": {
            "total": enquiries.count(),
            "open": enquiries.exclude(status="closed").count(),
            "overdue": enquiries.filter(status="routed", response_due_at__lt=now).count(),
        },
        "published_this_month": projects.filter(status="published", published_at__year=now.year,
                                                published_at__month=now.month).count(),
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def search(request):
    q = (request.GET.get("q") or "").strip()
    if len(q) < 3:
        return Response({"q": q, "results": []})
    user = request.user
    results = []
    for p in scoping.projects_for(user).filter(Q(title__icontains=q) | Q(project_ref__icontains=q)
                                               | Q(summary__icontains=q) | Q(institution_name__icontains=q))[:15]:
        results.append({"type": "project", "id": p.id, "title": p.title, "subtitle": p.project_ref or p.status,
                        "link": f"/projects/{p.id}"})
    for e in scoping.enquiries_for(user).filter(Q(reference__icontains=q) | Q(organisation__icontains=q)
                                                | Q(project_title__icontains=q))[:10]:
        results.append({"type": "enquiry", "id": e.id, "title": f"{e.reference} — {e.organisation}",
                        "subtitle": e.status, "link": f"/enquiries/{e.id}"})
    if scoping.is_staff(user):
        from .models import Institution
        for i in Institution.objects.filter(Q(name__icontains=q) | Q(code__icontains=q))[:10]:
            results.append({"type": "institution", "id": i.id, "title": i.name, "subtitle": f"{i.code} · {i.state}",
                            "link": "/institutions"})
    return Response({"q": q, "results": results})


EXPORTS = {
    "projects": (["project_ref", "institution_name", "title", "category", "status", "summary_clearance",
                  "photo_clearance", "grade", "score", "submitted_at", "published_at"],
                 lambda u: scoping.projects_for(u)),
    "enquiries": (["reference", "organisation", "partner_name", "email", "reason", "project_title", "status",
                   "priority", "routed_to", "created_at"], lambda u: scoping.enquiries_for(u)),
    "users": (["full_name", "email", "role", "status", "organisation", "created_at"], lambda u: scoping.users_for(u)),
}


def _plain(v):
    if v is None:
        return ""
    if hasattr(v, "isoformat"):
        v = timezone.localtime(v).strftime("%Y-%m-%d %H:%M") if hasattr(v, "tzinfo") and v.tzinfo else v.isoformat()
    text = str(v)
    return "'" + text if text.startswith(("=", "+", "-", "@")) else text


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def export_list(request, table):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    if table not in EXPORTS:
        return Response({"ok": False, "error": "Unknown list."}, status=404)
    if table == "users" and request.user.role != SUPERADMIN:
        return Response({"ok": False, "error": "Only the administrator can export accounts."}, status=403)
    cols, qs = EXPORTS[table]
    wb = Workbook()
    ws = wb.active
    ws.title = table.title()
    ws.append([c.replace("_", " ").title() for c in cols])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F6B3E")
    for obj in qs(request.user):
        ws.append([_plain(getattr(obj, c, "")) for c in cols])
    for i, _ in enumerate(cols, start=1):
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = 22
    ws.freeze_panes = "A2"
    out = io.BytesIO()
    wb.save(out)
    resp = HttpResponse(out.getvalue(),
                        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    resp["Content-Disposition"] = f'attachment; filename="nbte-{table}-{timezone.localdate():%Y%m%d}.xlsx"'
    return resp
