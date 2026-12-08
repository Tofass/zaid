from django.contrib import admin
from django.http import JsonResponse
from django.urls import path

from accounts import api as acc
from bookings import api as bk
from bookings import pages
from catalog import api as cat
from points import api as pts
from support import api as sup

admin.site.site_header = "EL-ZA Tours"
admin.site.site_title = "EL-ZA Tours"
admin.site.index_title = "Управление"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("healthz", lambda r: JsonResponse({"ok": True})),
    # organiser link and voucher check (server-rendered, no login)
    path("o/<str:token>", pages.organizer, name="organizer-link"),
    path("v/<str:token>", pages.voucher, name="voucher-check"),
    # auth
    path("api/auth/register", acc.register),
    path("api/auth/login", acc.login),
    path("api/auth/logout", acc.logout),
    path("api/auth/verify-email", acc.verify_email),
    path("api/auth/resend-verification", acc.resend_verification),
    path("api/auth/password-reset", acc.password_reset),
    path("api/auth/password-reset/confirm", acc.password_reset_confirm),
    path("api/me", acc.me),
    # catalogue
    path("api/meta", cat.meta),
    path("api/tours", cat.public_tours),
    path("api/tours/<slug:slug>", cat.public_tour),
    path("api/hotels", cat.hotels),
    path("api/partner/tours", cat.partner_tours),
    path("api/partner/tours/<slug:slug>", cat.partner_tour),
    # partner account
    path("api/bookings", bk.bookings),
    path("api/bookings/limits", bk.points_limit),
    path("api/bookings/<uuid:pk>", bk.booking_detail),
    path("api/bookings/<uuid:pk>/cancel", bk.booking_cancel),
    path("api/points", pts.points),
    path("api/referrals", pts.referrals),
    path("api/support/tickets", sup.tickets),
]
