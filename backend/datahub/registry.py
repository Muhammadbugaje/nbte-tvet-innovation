"""What the Data Hub can export and import, in dependency (import) order.

Users are exported without passwords (``password`` is never a column).
"""
from django.apps import apps


class Table:
    def __init__(self, key, title, label, exclude=(), clean_exclude=()):
        self.key, self.title, self.label = key, title, label
        self.exclude = set(exclude)
        self.clean_exclude = list(clean_exclude)

    @property
    def model(self):
        return apps.get_model(self.label)

    def fields(self):
        return [f for f in self.model._meta.concrete_fields if f.attname not in self.exclude]

    def queryset(self):
        return self.model._base_manager.all().order_by("pk")

    def validate(self, data):
        pass


_SKIP_FILES = ("photo", "file", "avatar")
TABLES = {t.key: t for t in [
    Table("institutions", "Institutions", "portal.Institution"),
    Table("categories", "Categories", "portal.Category"),
    Table("request_types", "Request types", "portal.RequestType"),
    Table("rules", "Business rules", "portal.Rule"),
    Table("users", "Users", "accounts.User",
          exclude=("password", "last_login", "is_superuser", "avatar"), clean_exclude=["password", "avatar"]),
    Table("projects", "Projects", "portal.Project", exclude=("photo",), clean_exclude=["photo"]),
    Table("reviews", "Reviews", "portal.Review"),
    Table("enquiries", "Enquiries", "portal.Enquiry"),
    Table("activity", "Activity", "portal.Activity"),
]}


def resolve(keys):
    keys = [k for k in (keys or TABLES) if k in TABLES]
    if not keys:
        keys = list(TABLES)
    return [TABLES[k] for k in TABLES if k in keys]


def catalogue():
    return [{"key": t.key, "title": t.title, "count": t.model._base_manager.count()} for t in TABLES.values()]
