from django.db.models import F
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from accounts.models import SUPERADMIN
from accounts.permissions import HasRole
from core import audit, ratelimit
from core.errors import RuleError
from portal import scoping

from . import codes
from .models import IssuedDocument, VerificationLog
from .services import issue, public_card


def _subject(user, kind, subject_id):
    if kind == "enquiry_referral_letter":
        return get_object_or_404(scoping.enquiries_for(user), pk=subject_id)
    if scoping.public_only_for(user):
        from django.http import Http404
        raise Http404
    return get_object_or_404(scoping.projects_for(user), pk=subject_id)


def _visible(user):
    """Issued documents are internal correspondence: never for partners or the public.

    They check a document's authenticity at /verify, which shows public facts only.
    """
    if scoping.public_only_for(user):
        return IssuedDocument.objects.none()
    project_ids = scoping.projects_for(user).values_list("id", flat=True)
    enquiry_ids = scoping.enquiries_for(user).values_list("id", flat=True)
    from django.db.models import Q
    return IssuedDocument.objects.filter(Q(subject_type="project", subject_id__in=list(project_ids))
                                         | Q(subject_type="enquiry", subject_id__in=list(enquiry_ids)))


def _row(d):
    return {"id": d.id, "kind": d.kind, "kind_label": d.get_kind_display(), "subject_id": d.subject_id,
            "title": d.title, "reference": d.reference, "short_code": d.short_code, "status": d.status,
            "watermark": d.watermark, "issued_at": d.issued_at.isoformat(), "verify_count": d.verify_count,
            "verify_token": d.token}


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def documents(request):
    qs = _visible(request.user)
    if request.GET.get("subject"):
        qs = qs.filter(subject_id=request.GET["subject"])
    return Response([_row(d) for d in qs[:200]])


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def issue_view(request):
    kind = str(request.data.get("kind", ""))
    subject = _subject(request.user, kind, str(request.data.get("subject_id", "")))
    if kind == "enquiry_referral_letter" and not scoping.is_staff(request.user):
        raise RuleError("Only NBTE staff can issue referral letters.", status_code=403)
    return Response(_row(issue(kind, subject, request.user)), status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def download(request, pk):
    doc = get_object_or_404(_visible(request.user), pk=pk)
    resp = FileResponse(doc.file.open("rb"), as_attachment=True, content_type="application/pdf",
                        filename=f"{doc.get_kind_display()} {doc.reference or doc.short_code}.pdf".replace("/", "-"))
    resp["X-Content-Type-Options"] = "nosniff"
    resp["Cache-Control"] = "private, no-store"
    return resp


@api_view(["POST"])
@permission_classes([HasRole(SUPERADMIN)])
def revoke(request, pk):
    doc = get_object_or_404(IssuedDocument, pk=pk)
    doc.status = "revoked"
    doc.revoked_reason = str(request.data.get("reason", ""))[:255] or "Revoked by NBTE"
    doc.save()
    audit.log("document_revoke", doc, note=doc.revoked_reason)
    return Response(_row(doc))


@api_view(["GET"])
@permission_classes([AllowAny])
def verify(request, code):
    ip = ratelimit.client_ip(request)
    if not ratelimit.hit("verify", ip, ratelimit.verify_limit()):
        return Response({"status": "rate_limited", "error": "Too many checks. Try again later."}, status=429)
    raw = (code or "").strip()
    short = codes.normalise_short_code(raw)
    doc = IssuedDocument.objects.filter(short_code=short).first() if short else \
        IssuedDocument.objects.filter(token=raw).first()
    VerificationLog.objects.create(document=doc, query=(short or codes.hashed(raw))[:80],
                                   result=doc.status if doc else "not_found", ip=ip)
    if doc is None:
        return Response({"status": "not_found", "error": "This is not an NBTE Innovation Portal code."})
    IssuedDocument.objects.filter(pk=doc.pk).update(verify_count=F("verify_count") + 1,
                                                     last_verified_at=timezone.now())
    return Response(public_card(doc))
