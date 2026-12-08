from django.utils import timezone
from rest_framework import authentication, exceptions, permissions

from .models import AuthToken, User


class BearerTokenAuthentication(authentication.BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        header = authentication.get_authorization_header(request).decode()
        if not header.startswith(self.keyword + " "):
            return None
        raw = header[len(self.keyword) + 1:].strip()
        token = AuthToken.objects.select_related("user").filter(key_hash=AuthToken.hash(raw), expires_at__gt=timezone.now()).first()
        if not token or not token.user.is_active or token.user.status == User.Status.BLOCKED:
            raise exceptions.AuthenticationFailed("invalid_token")
        request.auth_token = token
        return token.user, token

    def authenticate_header(self, request):
        return self.keyword


class IsApprovedPartner(permissions.BasePermission):
    """Prices, booking and Points are for approved partners only; a pending account sees its profile and status."""

    message = "partner_not_approved"

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_approved_partner)
