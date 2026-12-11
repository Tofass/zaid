from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import Category, Hotel, Offer, Resort, Tour
from .pricing import PriceBook


def num(d) -> int | float:
    """Money as a JSON number: whole euros stay integers."""
    return int(d) if d == d.to_integral_value() else float(d)


def offer_out(offer: Offer, book: PriceBook) -> dict | None:
    price = book.price(offer)
    if price is None:
        return None
    # Never the organiser, never the net price: this is everything a partner learns about an offer.
    return {
        "id": str(offer.id), "brand": offer.display_brand, "currency": price.currency,
        "partnerPrice": {"adult": num(price.adult), "child": num(price.child), "infant": num(price.infant)},
        "cancellation": offer.l10n("cancellation"),
        "priceUpdatedAt": price.net.valid_from.isoformat(),
    }


def tour_out(tour: Tour, book: PriceBook | None) -> dict:
    offers = [o for o in (offer_out(x, book) for x in tour.offers.all() if x.active) if o] if book else []
    return {
        "slug": tour.slug, "resort": tour.resort_id, "category": tour.category_id,
        "title": tour.l10n("title"), "short": tour.l10n("short"),
        "program": tour.l10n_lines("program"), "includes": tour.l10n_lines("includes"),
        "excludes": tour.l10n_lines("excludes"), "bring": tour.l10n_lines("bring"), "limits": tour.l10n("limits"),
        "days": tour.days, "pickup": tour.pickup_window, "durationHours": tour.duration_hours,
        "languages": tour.language_list, "offers": offers,
    }


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def catalogue(request):
    """The whole catalogue in one answer. Anyone gets the tours; only an approved partner gets offers and prices."""
    user = request.user
    partner = user if user.is_authenticated and user.is_approved_partner else None
    book = PriceBook(partner) if partner else None
    tours = list(Tour.objects.filter(status=Tour.Status.PUBLISHED).prefetch_related("offers__net_prices"))
    if partner:
        # A tour nobody can book yet (no active offer with a price) stays out of the partner's catalogue.
        out = [t for t in (tour_out(x, book) for x in tours) if t["offers"]]
    else:
        out = [tour_out(x, None) for x in tours if any(o.active and o.net_prices.all() for o in x.offers.all())]
    return Response({
        "prices": partner is not None,
        # True while placeholder tours are still published; the site then says that prices are examples.
        "sample": any(t.is_sample for t in tours),
        "resorts": [{"slug": r.slug, "name": r.l10n("name")} for r in Resort.objects.all()],
        "categories": [{"slug": c.slug, "name": c.l10n("name")} for c in Category.objects.all()],
        "tours": out,
    })


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def hotels(request):
    qs = Hotel.objects.filter(active=True, resort_id=request.query_params.get("resort", "")).select_related("district")
    return Response({"hotels": [
        {
            "id": h.id, "resort_id": h.resort_id, "district_id": h.district.code if h.district_id else "other",
            "name": h.name, "kind": h.kind, "lat": h.lat, "lon": h.lon,
            "pickup_zone": h.pickup_zone or None, "pickup_time": h.pickup_time or None,
        }
        for h in qs
    ]})
