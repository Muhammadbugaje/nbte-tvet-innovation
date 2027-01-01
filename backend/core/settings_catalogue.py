"""Smart settings catalogue (pattern from NBTE ICT ``*/settings_catalogue.py``).

Each row: key, default, type, group, description, and optional min/max or
choices. Only keys listed here can be stored; the API validates every change
against its row, so a typo can never switch a setting to nonsense.
"""
from dataclasses import dataclass, field

G_SECURITY = "Security"
G_IMPORTS = "Imports"
G_NOTIFY = "Notifications"
G_DOCS = "Documents"
G_PRIVACY = "Privacy"
G_MEDIA = "Media & files"


@dataclass(frozen=True)
class Setting:
    key: str
    default: object
    type: str  # int | bool | str | choice
    group: str
    label: str
    description: str
    min: int | None = None
    max: int | None = None
    choices: tuple = field(default_factory=tuple)


SETTINGS = (
    Setting("media.external_uploads", False, "bool", G_MEDIA, "Institutions upload files to NBTE",
            "Off (recommended): institutions and industry partners host their own photos and documents "
            "(Google Drive, Cloudinary, OneDrive …) and share a link — nothing they send is stored on NBTE "
            "servers. On: they may also upload files into NBTE storage. NBTE staff can always upload."),
    Setting("security.impersonation_minutes", 30, "int", G_SECURITY, "Act-as session length",
            "Minutes a superadmin can act as another user before the session ends on its own.", 5, 120),
    Setting("security.impersonation_allow_write", True, "bool", G_SECURITY, "Act-as may make changes",
            "Allow 'can make changes' act-as sessions. Off: every act-as session is read-only. "
            "Passwords, devices, exports, Data Hub and user admin stay blocked either way."),
    Setting("security.idle_minutes", 30, "int", G_SECURITY, "Sign out after inactivity (minutes)",
            "A signed-in screen left untouched this long warns, then signs out. 0 turns it off.", 0, 480),
    Setting("security.login_attempts", 5, "int", G_SECURITY, "Sign-in attempts before a pause",
            "Failed sign-ins from one address before it must wait 15 minutes.", 3, 20),
    Setting("security.max_devices", 10, "int", G_SECURITY, "Signed-in devices per person",
            "Oldest devices are signed out when someone signs in on more than this many.", 1, 50),
    Setting("security.password_min_length", 8, "int", G_SECURITY, "Minimum password length",
            "Fewest characters a new password may have.", 8, 64),
    Setting("imports.max_rows", 50000, "int", G_IMPORTS, "Rows per import file",
            "Most rows one sheet of a Data Hub import may have.", 1, 200000),
    Setting("imports.max_file_mb", 10, "int", G_IMPORTS, "Largest import file (MB)",
            "Biggest workbook the Data Hub accepts.", 1, 50),
    Setting("imports.blank_means_no_change", True, "bool", G_IMPORTS, "Blank cells change nothing",
            "When on, an empty cell in an import keeps the current value instead of clearing it."),
    Setting("notifications.email_enabled", True, "bool", G_NOTIFY, "Send e-mail notifications",
            "Master switch. When off, notices still appear in the portal but no e-mail is sent."),
    Setting("notifications.retention_days", 180, "int", G_NOTIFY, "Keep notifications for (days)",
            "Read notifications older than this are cleared by the nightly tidy-up.", 7, 3650),
    Setting("documents.verify_rate_per_hour", 60, "int", G_DOCS, "Public verifications per hour",
            "How many verification checks one address may make in an hour.", 10, 1000),
    Setting("privacy.export_includes_audit", True, "bool", G_PRIVACY, "Include audit trail in 'Download my data'",
            "Adds the actions a person took to their personal data download."),
)

BY_KEY = {s.key: s for s in SETTINGS}
GROUP_ORDER = (G_SECURITY, G_MEDIA, G_IMPORTS, G_NOTIFY, G_DOCS, G_PRIVACY)
