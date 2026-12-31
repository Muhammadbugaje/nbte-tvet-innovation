"""Who may see what. Every list and every object lookup goes through here.

* superadmin      — everything.
* other NBTE staff — everything except institutions' unsubmitted drafts.
* institution     — its own institution's projects, reviews, activity and the
                    enquiries routed to it; accounts of its own institution.
* industry partner — published projects (public fields only) and own enquiries.
* anonymous       — published projects (public fields only).
"""
from django.db.models import Q

from accounts.models import INDUSTRY, INSTITUTION, NBTE_STAFF, SUPERADMIN, User

from .models import Activity, Enquiry, Notification, Project, Review


def is_staff(user):
    return bool(user and user.is_authenticated and user.role in NBTE_STAFF)


def projects_for(user):
    qs = Project.objects.select_related("institution").prefetch_related("document_files")
    if not (user and user.is_authenticated):
        return qs.filter(status="published")
    if user.role == SUPERADMIN:
        return qs
    if user.role in NBTE_STAFF:
        return qs.exclude(status="draft")
    if user.role == INSTITUTION:
        return qs.filter(institution_id=user.institution_id) if user.institution_id else qs.none()
    return qs.filter(status="published")


def public_only_for(user):
    return not (user and user.is_authenticated) or user.role == INDUSTRY


def reviews_for(user):
    if is_staff(user):
        return Review.objects.all()
    if user and user.is_authenticated and user.role == INSTITUTION:
        return Review.objects.filter(project__institution_id=user.institution_id)
    return Review.objects.none()


def enquiries_for(user):
    qs = Enquiry.objects.prefetch_related("attachments")
    if is_staff(user):
        return qs
    if not (user and user.is_authenticated):
        return qs.none()
    if user.role == INSTITUTION:
        return qs.filter(routed_to_institution_id=user.institution_id) if user.institution_id else qs.none()
    return qs.filter(Q(partner=user) | Q(email__iexact=user.email))


def notifications_for(user):
    if not (user and user.is_authenticated):
        return Notification.objects.none()
    return (Notification.objects
            .filter(Q(audience="all") | Q(audience=user.role))
            .filter(Q(recipient__isnull=True) | Q(recipient=user))
            .filter(Q(institution__isnull=True) | Q(institution_id=user.institution_id)))


def activity_for(user):
    if is_staff(user):
        return Activity.objects.all()
    if user and user.is_authenticated and user.role == INSTITUTION:
        return Activity.objects.filter(project__institution_id=user.institution_id)
    return Activity.objects.none()


def users_for(user):
    if not (user and user.is_authenticated):
        return User.objects.none()
    if is_staff(user):
        return User.objects.select_related("institution")
    if user.role == INSTITUTION and user.institution_id:
        return User.objects.filter(Q(institution_id=user.institution_id) | Q(pk=user.pk))
    return User.objects.filter(pk=user.pk)
