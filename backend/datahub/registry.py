"""What the Data Hub can export and import, in dependency (import) order.

Users are exported without passwords (``password`` is never a column).
"""
from django.apps import apps


SENSITIVE_WORDS = ("password", "token", "secret", "phone", "ip", "otp")


class Table:
    def __init__(self, key, title, label, exclude=(), clean_exclude=(), group="Registry", description="", icon="table"):
        self.key, self.title, self.label = key, title, label
        self.exclude = set(exclude)
        self.clean_exclude = list(clean_exclude)
        self.group, self.description, self.icon = group, description, icon

    def depends_on(self):
        keys = {t.label: t.key for t in TABLES.values()}
        out = []
        for f in self.fields():
            if f.is_relation and f.related_model is not None:
                key = keys.get(f.related_model._meta.label)
                if key and key != self.key and key not in out:
                    out.append(key)
        return out

    def sensitive(self, attname):
        name = attname.lower()
        return any(w == name or name.startswith(w + "_") or name.endswith("_" + w) for w in SENSITIVE_WORDS)

    def last_updated(self):
        names = {f.name for f in self.model._meta.concrete_fields}
        for field in ("updated_at", "created_at", "submitted_at"):
            if field in names:
                row = self.model._base_manager.order_by(f"-{field}").values_list(field, flat=True).first()
                return row.isoformat() if row else None
        return None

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
    Table("institutions", "Institutions", "portal.Institution", group="Registry", icon="building",
          description="Polytechnics, colleges and their desk officers' home."),
    Table("categories", "Categories", "portal.Category", group="Configuration", icon="grid",
          description="Innovation categories projects are filed under."),
    Table("request_types", "Request types", "portal.RequestType", group="Configuration", icon="inbox",
          description="Kinds of enquiry industry partners can raise."),
    Table("rules", "Business rules", "portal.Rule", group="Configuration", icon="clipboard",
          description="Rules the workflow checks before each step."),
    Table("users", "Users", "accounts.User",
          exclude=("password", "last_login", "is_superuser", "avatar"), clean_exclude=["password", "avatar"],
          group="People", icon="users", description="Portal accounts and roles. Passwords are never exported."),
    Table("projects", "Projects", "portal.Project", exclude=("photo",), clean_exclude=["photo"], group="Work",
          icon="folder", description="Innovation projects with their status and scores."),
    Table("reviews", "Reviews", "portal.Review", group="Work", icon="check",
          description="Review committee scores and comments."),
    Table("enquiries", "Enquiries", "portal.Enquiry", group="Work", icon="message",
          description="Industry and public enquiries with their routing."),
    Table("activity", "Activity", "portal.Activity", group="Records", icon="activity",
          description="The activity feed shown on dashboards."),
]}


def resolve(keys):
    keys = [k for k in (keys or TABLES) if k in TABLES]
    if not keys:
        keys = list(TABLES)
    return [TABLES[k] for k in TABLES if k in keys]


def catalogue():
    return [{"key": t.key, "title": t.title, "count": t.model._base_manager.count(), "group": t.group,
             "description": t.description, "icon": t.icon, "depends_on": t.depends_on(),
             "fields": len(t.fields()), "updated_at": t.last_updated()} for t in TABLES.values()]
