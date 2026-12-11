from django.conf import settings
from django.contrib import admin
from django.urls import include, path

from accounts import api as accounts
from bookings import api as bookings
from catalog import api as catalog
from points import api as points
from support import api as support

admin.site.site_header = "EL-ZA Tours: управление"
admin.site.site_title = "EL-ZA Tours"
admin.site.index_title = "Панель управления"

api = [
    path("auth/register/", accounts.register),
    path("auth/login/", accounts.login),
    path("auth/logout/", accounts.logout),
    path("auth/password-reset/", accounts.password_reset),
    path("auth/password-reset/confirm/", accounts.password_reset_confirm),
    path("me/", accounts.me),
    path("me/password/", accounts.change_password),
    path("me/sessions/reset/", accounts.reset_sessions),
    path("me/documents/", accounts.documents),
    path("catalog/", catalog.catalogue),
    path("geo/hotels/", catalog.hotels),
    path("bookings/quote/", bookings.quote),
    path("bookings/", bookings.bookings),
    path("bookings/<uuid:pk>/", bookings.booking_detail),
    path("bookings/<uuid:pk>/cancel/", bookings.booking_cancel),
    path("feed/", bookings.feed),
    path("points/", points.points),
    path("referrals/", points.referrals),
    path("support/tickets/", support.tickets),
    path("public/voucher/<str:token>/", bookings.voucher_check),
    path("public/organizer/<str:token>/", bookings.organizer_confirm),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(api)),
]

if settings.FRONTEND_DIR.is_dir():
    from django.http import HttpResponseNotFound

    def not_found(request, exception=None):
        page = settings.FRONTEND_DIR / "404.html"
        return HttpResponseNotFound(page.read_bytes()) if page.is_file() else HttpResponseNotFound("Not found")

    handler404 = not_found
