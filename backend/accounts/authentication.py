"""Bearer JWT authentication (pattern from NBTE ICT ``api/authentication.py``).

* expired access token          -> 401 ``token_expired``
* bad token                     -> 401 ``not_authenticated``
* user deactivated since issue  -> 403 ``account_inactive``
* impersonation token (``imp`` claim) whose session ended/expired -> 401 ``impersonation_ended``

On success the actor (and the real superadmin, when impersonating) is put on
the request context, so services and the audit trail record both people.
"""
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import ExpiredTokenError, TokenError
from rest_framework_simplejwt.tokens import AccessToken

from core import context


class TokenExpired(exceptions.AuthenticationFailed):
    default_detail = "Your session has expired. Please sign in again."
    default_code = "token_expired"


class AccountInactive(exceptions.PermissionDenied):
    default_detail = "This account is inactive. Contact the system administrator."
    default_code = "account_inactive"


class ImpersonationEnded(exceptions.AuthenticationFailed):
    default_detail = "The act-as session has ended."
    default_code = "impersonation_ended"


class SessionRevoked(exceptions.AuthenticationFailed):
    default_detail = "This device was signed out. Please sign in again."
    default_code = "session_revoked"


class PortalJWTAuthentication(JWTAuthentication):
    www_authenticate_realm = "api"

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            return None
        raw = self.get_raw_token(header)
        if raw is None:
            return None
        try:
            token = AccessToken(raw)
        except ExpiredTokenError:
            raise TokenExpired() from None
        except TokenError:
            raise exceptions.NotAuthenticated("Invalid token.") from None
        user = self.get_user(token)
        if not user.is_active:
            raise AccountInactive()

        sid = token.get("sid")
        if sid:
            from .center import active
            if active(sid) is None:
                raise SessionRevoked()

        impersonator = None
        session_id = token.get("imp_session")
        if session_id:
            from core.impersonation import active_session, guard
            session = active_session(session_id, target=user)
            if session is None:
                raise ImpersonationEnded()
            impersonator = session.staff
            guard(request, session)
        request.impersonator = impersonator
        context.set("actor", user)
        context.set("impersonator", impersonator)
        return user, token
