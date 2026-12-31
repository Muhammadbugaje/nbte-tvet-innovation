"""Uploads (photo, supporting documents, enquiry attachments) and signed download links."""
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, MultiPartParser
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
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def project_photo(request, pk):
    project = get_object_or_404(scoping.projects_for(request.user), pk=pk)
    if request.method == "DELETE":
        return Response(_record(request, s.remove_project_photo(request.user, project)))
    caption = request.data.get("caption")
    return Response(_record(request, s.set_project_photo(request.user, project, _upload(request), caption)))


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def project_documents(request, pk):
    project = get_object_or_404(scoping.projects_for(request.user), pk=pk)
    doc = s.add_project_document(request.user, project, _upload(request))
    return Response({"id": doc.id, "name": doc.name, "size": doc.size, "type": doc.content_type, "has_file": True},
                    status=201)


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
    doc = get_object_or_404(project.document_files.exclude(file=""), pk=doc_id)
    return Response({"url": link_for(doc), "name": doc.name})


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def enquiry_attachments(request, pk):
    from core.uploads import validate_upload

    from .models import EnquiryAttachment
    enquiry = get_object_or_404(scoping.enquiries_for(request.user), pk=pk)
    if enquiry.attachments.count() >= 5:
        raise RuleError("Up to 5 attachments can be added to an enquiry.")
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
    return Response({"url": link_for(att), "name": att.name})
