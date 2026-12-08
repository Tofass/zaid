"""Catalogue API. The public view has no prices; approved partners get offers with their own price.

Organiser contacts, net prices and markups are never serialised here.
"""
from django.db.models import Count
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from accounts.auth import BearerTokenAuthentication, IsApprovedPartner

from .models import Category, District, Hotel, Region, Resort, Tour, TourOffer
from .pricing import NoPrice, quote


def meta_payload():
    return {
        "regions": [{"slug": r.slug, "name": r.name} for r in Region.objects.all()],
        "resorts": [{"slug": r.slug, "region": r.region_id, "name": r.name, "known": r.known} for r in Resort.objects.all()],
        "categories": [{"slug": c.slug, "name": c.name} for c in Category.objects.all()],
        "districts": [
            {"id": d.id, "resort": d.resort_id, "name": d.name, "lat": d.lat, "lon": d.lon, "osm": d.osm_ref or None, "hotels": d.n}
            for d in District.objects.all().annotate(n=Count("hotels"))
        ],
    }


def offer_payload(o: TourOffer, partner):
    try:
        q = quote(o, partner)
    except NoPrice:
        return None
    return {
        "id": o.pk,
        "brand": o.display_brand,
        "currency": q.currency,
        "partnerPrice": {k: float(v) for k, v in q.partner.items()},
        "cancellation": o.cancellation,
        "priceUpdatedAt": q.updated_at,
        "pickup": o.pickup_window,
        "days": o.days_of_week,
    }


def tour_payload(t: Tour, partner=None):
    offers = [o for o in t.offers.all() if o.status == TourOffer.Status.ACTIVE]
    first = offers[0] if offers else None
    days = sorted({d for o in offers for d in o.days_of_week})
    langs = []
    for o in offers:
        for lang in o.guide_languages:
            if lang not in langs:
                langs.append(lang)
    data = {
        "slug": t.slug,
        "resort": t.resort_id,
        "category": t.category_id,
        "title": t.title,
        "short": t.short,
        "program": t.program,
        "includes": t.includes,
        "excludes": t.excludes,
        "bring": t.bring,
        "limits": t.limits,
        "days": days,
        "pickup": first.pickup_window if first else "",
        "durationHours": float(first.duration_hours) if first else 0,
        "languages": langs,
        "isSample": t.is_sample,
        "offers": [],
    }
    if partner is not None:
        data["offers"] = [p for p in (offer_payload(o, partner) for o in offers) if p]
    return data


def published():
    return Tour.objects.filter(status=Tour.Status.PUBLISHED).prefetch_related("offers")


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def meta(request):
    return Response(meta_payload())


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def public_tours(request):
    return Response([tour_payload(t) for t in published()])


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def public_tour(request, slug):
    t = published().filter(slug=slug).first()
    return Response(tour_payload(t)) if t else Response({"error": "not_found"}, status=404)


@api_view(["GET"])
@authentication_classes([BearerTokenAuthentication])
@permission_classes([IsApprovedPartner])
def partner_tours(request):
    return Response([tour_payload(t, request.user) for t in published()])


@api_view(["GET"])
@authentication_classes([BearerTokenAuthentication])
@permission_classes([IsApprovedPartner])
def partner_tour(request, slug):
    t = published().filter(slug=slug).first()
    return Response(tour_payload(t, request.user)) if t else Response({"error": "not_found"}, status=404)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def hotels(request):
    """Hotels of one resort, for the booking form. Names stay as in OpenStreetMap."""
    resort = request.query_params.get("resort", "")
    qs = Hotel.objects.filter(resort_id=resort).values_list("id", "district_id", "name", "kind", "lat", "lon", "pickup_zone_id")
    rows = [
        {"id": i, "resort_id": resort, "district_id": d, "name": n, "kind": k, "lat": la, "lon": lo, "pickup_zone": z}
        for i, d, n, k, la, lo, z in qs
    ]
    return Response(rows)
