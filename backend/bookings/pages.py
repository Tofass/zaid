"""Two small server-rendered pages that must work without the partner site or a login:
the organiser's confirm/decline link and the voucher check behind the QR code."""
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from catalog.models import tx

from .models import BookingStatus as S, OrganizerConfirmation, Voucher
from .services import BookingError, organizer_respond


def _guests(b):
    return f"{b.adults} + {b.children} + {b.infants}"


@require_http_methods(["GET", "POST"])
def organizer(request, token):
    link = OrganizerConfirmation.find(token)
    if not link:
        return render(request, "public/organizer.html", {"state": "invalid"}, status=404)
    b = link.booking
    ctx = {"link": link, "b": b, "tour": tx(b.offer.tour.title, "tr"), "tour_ru": tx(b.offer.tour.title, "ru"), "guests": _guests(b), "state": "open" if link.usable else ("done" if link.responded_at else "expired")}
    if request.method == "POST" and link.usable:
        try:
            organizer_respond(link, request.POST.get("response", ""), request.POST.get("reason", "")[:500], request.POST.get("pickup_time", "")[:20])
            link.refresh_from_db()
            ctx.update(state="done", link=link)
        except BookingError as e:
            ctx["error"] = e.code
    return render(request, "public/organizer.html", ctx)


def voucher(request, token):
    v = Voucher.objects.select_related("booking__offer__tour").filter(qr_token=token).first()
    if not v:
        return render(request, "public/voucher.html", {"state": "invalid"}, status=404)
    b = v.booking
    valid = v.revoked_at is None and b.status in (S.CONFIRMED, S.MODIFIED, S.COMPLETED)
    # Shows only what the organiser needs at pickup; no prices, no partner details.
    return render(request, "public/voucher.html", {
        "state": "valid" if valid else "revoked", "b": b, "tour": tx(b.offer.tour.title, "tr"), "tour_ru": tx(b.offer.tour.title, "ru"),
        "guests": _guests(b), "past": b.tour_date < timezone.localdate(),
    })
