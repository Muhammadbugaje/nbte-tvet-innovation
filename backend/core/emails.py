"""Transactional e-mail (pattern from NBTE ICT ``core/emails.py``).

``send(subject, to, body, html=None)`` never raises: a failed e-mail must not
undo a workflow action. Dev uses the console backend; production points
EMAIL_* at Brevo SMTP. The portal setting ``simulatedEmail`` turns delivery
off and only records the message.
"""
import logging

from django.conf import settings
from django.core.mail import EmailMultiAlternatives

logger = logging.getLogger(__name__)


def _simulated():
    try:
        from portal.models import PortalSettings
        return bool(PortalSettings.current().get("simulatedEmail"))
    except Exception:
        return False


def send(subject, to, body, html=None):
    recipients = [r for r in ([to] if isinstance(to, str) else list(to or [])) if r]
    if not recipients:
        return False
    if _simulated():
        logger.info("[simulated e-mail] to=%s subject=%s", recipients, subject)
        return False
    try:
        msg = EmailMultiAlternatives(subject, body, settings.DEFAULT_FROM_EMAIL, recipients)
        if html:
            msg.attach_alternative(html, "text/html")
        msg.send()
        return True
    except Exception:  # pragma: no cover - transport failures are logged, never raised
        logger.exception("E-mail to %s failed", recipients)
        return False
