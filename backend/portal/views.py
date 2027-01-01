"""REST API for the portal.

* ``GET /api/v1/bootstrap/``  the role-scoped ``PortalState`` the React store hydrates from.
* ``/api/v1/projects/``       list/create/retrieve/patch + one POST per workflow action.
* ``/api/v1/enquiries/``      list/retrieve + workflow actions.
* ``/api/v1/public/…``        the showcase projection and the public enquiry form (no auth).
* admin resources            institutions, users, categories, rules, request types, settings, permissions.

Views never decide rules: they resolve the object inside the caller's scope
(404 outside it), call ``portal.services`` and return the fresh record.
"""
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from accounts.models import IR_OFFICER, NBTE_DESK, SUPERADMIN, User
from accounts.permissions import HasRole
from accounts.serializers import UserSerializer, UserWriteSerializer
from core import ratelimit
from core.errors import RuleError

from . import scoping
from . import services as s
from .models import (Category, Enquiry, Institution, Notification, PortalSettings, Project, RequestType,
                     RolePermission, Rule)
from .rules.publication import evaluate_gate, get_public_project
from .serializers import (CategorySerializer, InstitutionSerializer, RequestTypeSerializer, RuleSerializer,
                          activity_record, enquiry_record, notification_record, project_record, review_record)

DATA_VERSION = 10
ADMIN = HasRole(SUPERADMIN)


def _show_scores(user):
    if scoping.is_staff(user):
        return True
    return bool(PortalSettings.current().get("showScoresToInstitutions"))


def permissions_matrix():
    matrix = {}
    for row in RolePermission.objects.all():
        matrix.setdefault(row.role, {})[row.module] = row.actions
    return matrix


def public_settings(full):
    keys = ("portalName", "supportEmail", "organisation", "brandTagline", "contactPhone", "contactAddress",
            "academicYear", "allowSelfRegistration", "submissionOpen", "maintenanceMode", "itemsPerPage",
            "demoRibbon", "showDemoCredentials", "publicationGate", "defaultEnquiryDays", "defaultReviewDays",
            "reviewPassScore", "simulatedEmail", "requireEmailVerification", "defaultRole",
            "showScoresToInstitutions")
    return {k: full[k] for k in keys if k in full}


# ---------------------------------------------------------------------------
# Bootstrap — the whole scoped state in one call
# ---------------------------------------------------------------------------
@api_view(["GET"])
@permission_classes([AllowAny])
def bootstrap(request):
    user = request.user if request.user.is_authenticated else None
    public_only = scoping.public_only_for(user)
    scores = _show_scores(user)
    projects = [project_record(p, viewer=user, public_only=public_only, show_scores=scores)
                for p in scoping.projects_for(user)]
    full_settings = PortalSettings.current()
    data = {
        "version": DATA_VERSION,
        "institutions": InstitutionSerializer(Institution.objects.all(), many=True).data if user else
        [{"id": i.id, "code": i.code, "name": i.name, "state": i.state, "zone": i.zone, "category": i.category,
          "ownership": i.ownership, "status": i.status, "portal_enabled": i.portal_enabled, "desk_officer_name": "",
          "desk_officer_designation": "", "desk_officer_email": "", "desk_officer_phone": "",
          "created_at": i.created_at.isoformat()} for i in Institution.objects.all()],
        "projects": projects,
        "users": UserSerializer(scoping.users_for(user), many=True).data if user else [],
        "reviews": [review_record(r, scores) for r in scoping.reviews_for(user)],
        "enquiries": [enquiry_record(e) for e in scoping.enquiries_for(user)],
        "notifications": [notification_record(n) for n in scoping.notifications_for(user)[:100]],
        "activity": [activity_record(a) for a in scoping.activity_for(user)[:60]],
        "requestTypes": RequestTypeSerializer(RequestType.objects.all(), many=True).data,
        "categories": CategorySerializer(Category.objects.all(), many=True).data,
        "rules": RuleSerializer(Rule.objects.all(), many=True).data,
        "permissions": permissions_matrix(),
        "settings": full_settings if (user and user.role == SUPERADMIN) else public_settings(full_settings),
    }
    if user:
        from core import config
        from .services import uploads_allowed
        data["settings"] = {**data["settings"], "idleMinutes": int(config.get("security.idle_minutes", 30)),
                            "mediaLinksOnly": not uploads_allowed(request.user)}
    return Response(data)


# ---------------------------------------------------------------------------
# Public showcase
# ---------------------------------------------------------------------------
def _public_item(p):
    view = get_public_project(p)
    if view is not None:
        view["published_at"] = p.published_at.isoformat() if p.published_at else None
    return view


@api_view(["GET"])
@permission_classes([AllowAny])
def public_projects(request):
    qs = Project.objects.filter(status="published").order_by("-published_at")
    q = (request.GET.get("q") or "").strip()
    if q:
        qs = qs.filter(Q(title__icontains=q) | Q(summary__icontains=q) | Q(institution_name__icontains=q))
    if request.GET.get("category"):
        qs = qs.filter(category=request.GET["category"])
    if request.GET.get("institution"):
        qs = qs.filter(Q(institution_id=request.GET["institution"]) | Q(institution_name=request.GET["institution"]))
    items = [v for v in (_public_item(p) for p in qs) if v]
    return Response({"count": len(items), "results": items})


@api_view(["GET"])
@permission_classes([AllowAny])
def public_project(request, slug):
    p = Project.objects.filter(status="published").filter(Q(public_slug=slug) | Q(id=slug)).first()
    view = _public_item(p) if p else None
    if view is None:
        return Response({"ok": False, "error": "Not found."}, status=404)
    return Response(view)


@api_view(["POST"])
@permission_classes([AllowAny])
def public_enquiry(request):
    ip = ratelimit.client_ip(request)
    if not ratelimit.hit("enquiry", ip, ratelimit.PUBLIC_ENQUIRIES):
        return Response({"ok": False, "error": "Too many enquiries from this address. Please try again later.",
                         "code": "rate_limited"}, status=429)
    actor = request.user if request.user.is_authenticated else None
    enquiry = s.add_enquiry(actor, request.data)
    return Response({"ok": True, "id": enquiry.id, "reference": enquiry.reference}, status=201)


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------
def _date(value):
    return value if value else None


class ProjectViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    lookup_value_regex = "[^/]+"

    def get_queryset(self):
        return scoping.projects_for(self.request.user)

    def _record(self, project):
        project.refresh_from_db()
        user = self.request.user
        return project_record(project, viewer=user, public_only=scoping.public_only_for(user),
                              show_scores=_show_scores(user))

    def list(self, request):
        return Response([self._record(p) for p in self.get_queryset()])

    def retrieve(self, request, pk=None):
        return Response(self._record(self.get_object()))

    def create(self, request):
        project = s.create_project(request.user, request.data)
        return Response(self._record(project), status=status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        project = s.update_project_content(request.user, self.get_object(), request.data)
        return Response(self._record(project))

    def destroy(self, request, pk=None):
        s.delete_project(request.user, self.get_object())
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["get"])
    def gate(self, request, pk=None):
        return Response(evaluate_gate(self.get_object()))

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return Response(self._record(s.submit_project(request.user, self.get_object())))

    @action(detail=True, methods=["post"])
    def resubmit(self, request, pk=None):
        return Response(self._record(s.resubmit_project(request.user, self.get_object())))

    @action(detail=True, methods=["post"])
    def withdraw(self, request, pk=None):
        return Response(self._record(s.withdraw_project(request.user, self.get_object(), request.data.get("reason", ""))))

    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        p = s.assign_reviewer(request.user, self.get_object(), request.data.get("reviewer_id", ""),
                              request.data.get("due_at"))
        return Response(self._record(p))

    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        project = self.get_object()
        s.submit_review(request.user, project, request.data)
        return Response(self._record(project))

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        return Response(self._record(s.publish_project(request.user, self.get_object())))

    @action(detail=True, methods=["post"])
    def unpublish(self, request, pk=None):
        return Response(self._record(s.unpublish_project(request.user, self.get_object(), request.data.get("reason", ""))))

    @action(detail=True, methods=["post"], url_path="request-clearance")
    def request_clearance(self, request, pk=None):
        return Response(self._record(s.request_clearance_update(request.user, self.get_object(),
                                                                request.data.get("message", ""))))

    @action(detail=True, methods=["post"])
    def clearances(self, request, pk=None):
        return Response(self._record(s.update_clearances(request.user, self.get_object(), request.data)))


# ---------------------------------------------------------------------------
# Enquiries
# ---------------------------------------------------------------------------
class EnquiryViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    lookup_value_regex = "[^/]+"

    def get_queryset(self):
        return scoping.enquiries_for(self.request.user)

    def _record(self, e):
        e.refresh_from_db()
        return enquiry_record(e)

    def list(self, request):
        return Response([enquiry_record(e) for e in self.get_queryset()])

    def retrieve(self, request, pk=None):
        return Response(enquiry_record(self.get_object()))

    def create(self, request):
        """Staff 'log an enquiry' and signed-in partners."""
        return Response(self._record(s.add_enquiry(request.user, request.data)), status=201)

    @action(detail=True, methods=["post"])
    def route(self, request, pk=None):
        d = request.data
        return Response(self._record(s.route_enquiry(request.user, self.get_object(), d.get("institution_id"),
                                                     d.get("response_due_at"), d.get("notes", ""))))

    @action(detail=True, methods=["post"])
    def hold(self, request, pk=None):
        return Response(self._record(s.hold_enquiry(request.user, self.get_object(), request.data.get("notes", ""))))

    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        return Response(self._record(s.close_enquiry(request.user, self.get_object(), request.data.get("outcome", ""),
                                                     request.data.get("notes", ""))))

    @action(detail=True, methods=["post"])
    def respond(self, request, pk=None):
        return Response(self._record(s.respond_to_enquiry(request.user, self.get_object(), request.data.get("body", ""))))

    @action(detail=True, methods=["post"], url_path="status")
    def set_status(self, request, pk=None):
        return Response(self._record(s.set_enquiry_status(request.user, self.get_object(), request.data.get("status"))))

    @action(detail=True, methods=["post"])
    def notes(self, request, pk=None):
        return Response(self._record(s.update_enquiry_notes(request.user, self.get_object(), request.data.get("notes", ""))))


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def notification_read(request, pk):
    n = get_object_or_404(scoping.notifications_for(request.user), pk=pk)
    if request.user.id not in n.read_by:
        n.read_by = [*n.read_by, request.user.id]
        n.save(update_fields=["read_by"])
    return Response({"ok": True})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def notifications_read_all(request):
    for n in scoping.notifications_for(request.user):
        if request.user.id not in n.read_by:
            n.read_by = [*n.read_by, request.user.id]
            n.save(update_fields=["read_by"])
    return Response({"ok": True})


# ---------------------------------------------------------------------------
# Administration
# ---------------------------------------------------------------------------
class AdminWriteMixin:
    """Reads for any signed-in user; writes need one of ``write_roles``."""
    write_roles = (SUPERADMIN,)

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return [HasRole(*self.write_roles)()]


class InstitutionViewSet(AdminWriteMixin, viewsets.ModelViewSet):
    queryset = Institution.objects.all()
    serializer_class = InstitutionSerializer
    write_roles = (SUPERADMIN, NBTE_DESK)
    lookup_value_regex = "[^/]+"


class CategoryViewSet(AdminWriteMixin, viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    lookup_value_regex = "[^/]+"


class RuleViewSet(AdminWriteMixin, viewsets.ModelViewSet):
    queryset = Rule.objects.all()
    serializer_class = RuleSerializer
    lookup_value_regex = "[^/]+"


class RequestTypeViewSet(AdminWriteMixin, viewsets.ModelViewSet):
    queryset = RequestType.objects.all()
    serializer_class = RequestTypeSerializer
    lookup_value_regex = "[^/]+"


class UserViewSet(viewsets.ModelViewSet):
    lookup_value_regex = "[^/]+"

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return [HasRole(SUPERADMIN)()]

    def get_queryset(self):
        return scoping.users_for(self.request.user)

    def get_serializer_class(self):
        return UserSerializer if self.request.method in ("GET", "HEAD") else UserWriteSerializer

    def create(self, request, *args, **kwargs):
        ser = UserWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(UserSerializer(ser.save()).data, status=201)

    def update(self, request, *args, **kwargs):
        ser = UserWriteSerializer(self.get_object(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        return Response(UserSerializer(ser.save()).data)

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        if user.pk == request.user.pk:
            raise RuleError("You cannot delete your own account.")
        user.delete()
        return Response(status=204)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def portal_settings(request):
    if request.method == "PATCH":
        if request.user.role != SUPERADMIN:
            return Response({"ok": False, "error": "Only the administrator can change settings."}, status=403)
        obj = PortalSettings.load()
        incoming = {k: v for k, v in dict(request.data).items() if k not in ("idleMinutes", "mediaLinksOnly")}  # lives in smart settings
        obj.data = {**PortalSettings.current(), **incoming}
        obj.save()
    full = PortalSettings.current()
    return Response(full if request.user.role == SUPERADMIN else public_settings(full))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def permissions_list(request):
    return Response(permissions_matrix())


@api_view(["PUT"])
@permission_classes([ADMIN])
def permission_set(request, role, module):
    actions = [a for a in (request.data.get("actions") or [])
               if a in ("view", "create", "edit", "delete", "approve", "publish")]
    RolePermission.objects.update_or_create(role=role, module=module, defaults={"actions": actions})
    return Response(permissions_matrix())


@api_view(["POST"])
@permission_classes([ADMIN])
def permissions_reset(request):
    from django.core.management import call_command
    from django.conf import settings as dj
    import json
    seed = json.loads((dj.REPO_DIR / "supabase/seed/portal-seed.json").read_text())
    RolePermission.objects.all().delete()
    for role, modules in seed.get("permissions", {}).items():
        for module, actions in modules.items():
            RolePermission.objects.create(role=role, module=module, actions=actions)
    return Response(permissions_matrix())


@api_view(["GET"])
@permission_classes([HasRole(SUPERADMIN, NBTE_DESK, IR_OFFICER)])
def reviewers(request):
    qs = User.objects.filter(role="review_committee", status="active")
    return Response(UserSerializer(qs, many=True).data)
