"""Shared API pieces: one error shape for the frontend, and the partner permission."""
from rest_framework import permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import exception_handler as drf_handler

from bookings.services import BookingError
from config.i18n import L


def _first(value):
    while isinstance(value, (list, tuple)) and value:
        value = value[0]
    if isinstance(value, dict) and value:
        value = _first(next(iter(value.values())))
    return str(value)


def exception_handler(exc, context):
    """Every error is {code, detail, fields?}; `fields` maps a form field to its message."""
    if isinstance(exc, BookingError):
        body = {"code": exc.code, "detail": exc.message}
        if exc.field:
            body["fields"] = {exc.field: exc.message}
        return Response(body, status=status.HTTP_400_BAD_REQUEST)
    response = drf_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, ValidationError) and isinstance(response.data, dict):
        fields = {k: _first(v) for k, v in response.data.items() if k != "non_field_errors"}
        detail = _first(response.data.get("non_field_errors") or next(iter(response.data.values())))
        response.data = {"code": "validation", "detail": detail, "fields": fields}
    else:
        detail = response.data.get("detail", "") if isinstance(response.data, dict) else _first(response.data)
        response.data = {"code": getattr(detail, "code", None) or "error", "detail": str(detail)}
    return response


class IsApprovedPartner(permissions.BasePermission):
    """Prices and bookings are for approved partners only; a pending account sees its profile and nothing else."""

    code = "not_approved"

    @property
    def message(self):
        return L("Аккаунт ещё не одобрен.", "Hesap henüz onaylanmadı.", "The account is not approved yet.")

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_approved_partner)


class _ByIp(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class AuthThrottle(_ByIp):
    """Login, registration and password change: slows down guessing from one address."""

    scope = "auth"


class PublicTokenThrottle(_ByIp):
    """Voucher check and organiser links: slows down guessing of tokens."""

    scope = "public_token"
