"""Links to media that institutions host themselves (Google Drive, Cloudinary,
OneDrive, Dropbox, their own site …).

A link is accepted only when it is https, has a public host name (no IPs on
private ranges, no localhost, no user:password@), and is at most 500 chars.
Google Drive "share" links are rewritten to a direct image link so photos
render in the portal; documents keep the share link so Drive's viewer opens.
"""
import ipaddress
import re
from urllib.parse import urlsplit

from core.errors import RuleError

MAX_LEN = 500
_DRIVE = re.compile(r"^/file/d/([A-Za-z0-9_-]{5,})")
_BLOCKED_HOSTS = {"localhost", "localhost.localdomain", "0.0.0.0"}


def _refuse(msg):
    raise RuleError(msg, {"url": msg})


def clean_media_link(raw, kind="image"):
    url = str(raw or "").strip()
    if not url:
        _refuse("Paste a link to the file.")
    if len(url) > MAX_LEN:
        _refuse(f"The link is longer than {MAX_LEN} characters.")
    parts = urlsplit(url)
    if parts.scheme != "https":
        _refuse("Use a secure link that starts with https://.")
    if parts.username or parts.password:
        _refuse("Links must not contain a user name or password.")
    host = (parts.hostname or "").lower().rstrip(".")
    if not host or "." not in host or host in _BLOCKED_HOSTS or host.endswith(".local"):
        _refuse("Use a public link (Google Drive, Cloudinary, OneDrive, your website …).")
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None:
        _refuse("Use a web address, not an IP address.")
    if any(c in url for c in '<>"\'` \n\r\t'):
        _refuse("The link contains characters that are not allowed.")
    if kind == "image" and host == "drive.google.com":
        m = _DRIVE.match(parts.path)
        if m:
            return f"https://drive.google.com/thumbnail?id={m.group(1)}&sz=w1600"
    return url


def is_external(url):
    return str(url or "").startswith("https://")
