"""Uploads (photo, supporting documents, enquiry attachments) and signed download links."""
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.errors import RuleError
from core.files import link_for

from . import scoping
from . import services as s
from .serializers import project_record
from .views import _show_scores


def _record(request, project):
    project.refresh_from_db()
    return project_record(project, viewer=request.user, public_only=scoping.public_only_for(request.user),
                          show_scores=_show_scores(request.user))


def _upload(request):
    upload = request.FILES.get("file")
    if upload is None:
        raise RuleError("Choose a file to upload.")
    return upload


@api_view(["POST", "DELETE"])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@permission_classes([IsAuthenticated])
def project_photo(request, pk):
    project = get_object_or_404(scoping.projects_for(request.user), pk=pk)
    if request.method == "DELETE":
        return Response(_record(request, s.remove_project_photo(request.user, project)))
    caption = request.data.get("caption")
    if "url" in request.data and "file" not in request.FILES:
        return Response(_record(request, s.set_project_photo_link(request.user, project, request.data.get("url"), caption)))
    return Response(_record(request, s.set_project_photo(request.user, project, _upload(request), caption)))


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@permission_classes([IsAuthenticated])
def project_documents(request, pk):
    project = get_object_or_404(scoping.projects_for(request.user), pk=pk)
    if "url" in request.data and "file" not in request.FILES:
        doc = s.add_project_document_link(request.user, project, request.data.get("url"), request.data.get("name"))
    else:
        doc = s.add_project_document(request.user, project, _upload(request))
    return Response({"id": doc.id, "name": doc.name, "size": doc.size, "type": doc.content_type,
                     "has_file": bool(doc.file), "is_link": bool(doc.url)}, status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def project_document(request, pk, doc_id):
    project = get_object_or_404(scoping.projects_for(request.user), pk=pk)
    doc = get_object_or_404(project.document_files, pk=doc_id)
    s.delete_project_document(request.user, project, doc)
    return Response(status=204)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def project_document_link(request, pk, doc_id):
    if scoping.public_only_for(request.user):
        return Response({"ok": False, "error": "Not found."}, status=404)
    project = get_object_or_404(scoping.projects_for(request.user), pk=pk)
    doc = get_object_or_404(project.document_files, pk=doc_id)
    if doc.url:
        return Response({"url": doc.url, "name": doc.name, "external": True})
    if not doc.file:
        return Response({"ok": False, "error": "Not found."}, status=404)
    return Response({"url": link_for(doc), "name": doc.name})


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@permission_classes([IsAuthenticated])
def enquiry_attachments(request, pk):
    from core.uploads import validate_upload

    from .models import EnquiryAttachment
    enquiry = get_object_or_404(scoping.enquiries_for(request.user), pk=pk)
    if enquiry.attachments.count() >= 5:
        raise RuleError("Up to 5 attachments can be added to an enquiry.")
    if "url" in request.data and "file" not in request.FILES:
        from core.links import clean_media_link
        link = clean_media_link(request.data.get("url"), "document")
        name = (str(request.data.get("name") or "").strip() or link.rsplit("/", 1)[-1] or "Linked file")[:255]
        att = EnquiryAttachment.objects.create(enquiry=enquiry, url=link, name=name, uploaded_by=request.user)
        s.record_activity(request.user.full_name, request.user.get_role_display(),
                          f"linked “{att.name}” to {enquiry.reference}")
        return Response({"id": att.id, "name": att.name, "size": 0, "type": "", "is_link": True}, status=201)
    s.require_uploads_allowed(request.user)
    upload = _upload(request)
    validate_upload(upload, "document")
    att = EnquiryAttachment(enquiry=enquiry, name=upload.name[:255], size=upload.size,
                            content_type=getattr(upload, "content_type", "") or "", uploaded_by=request.user)
    att.file.save(upload.name, upload, save=False)
    att.save()
    s.record_activity(request.user.full_name, request.user.get_role_display(),
                      f"attached “{att.name}” to {enquiry.reference}")
    return Response({"id": att.id, "name": att.name, "size": att.size, "type": att.content_type}, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def enquiry_attachment_link(request, pk, att_id):
    enquiry = get_object_or_404(scoping.enquiries_for(request.user), pk=pk)
    att = get_object_or_404(enquiry.attachments, pk=att_id)
    if att.url:
        return Response({"url": att.url, "name": att.name, "external": True})
    return Response({"url": link_for(att), "name": att.name})
