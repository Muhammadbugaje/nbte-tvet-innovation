from rest_framework.permissions import BasePermission


def HasRole(*roles):
    """Permission class factory: the signed-in user must hold one of ``roles``."""
    class _HasRole(BasePermission):
        message = "Your role cannot do this."

        def has_permission(self, request, view):
            return bool(request.user and request.user.is_authenticated and request.user.role in roles)
    _HasRole.__name__ = f"HasRole_{'_'.join(roles)}"
    return _HasRole
