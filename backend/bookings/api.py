from django.http import Http404
from django.utils import timezone
from rest_framework import permissions, serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response

from catalog.api import num
from config.api import IsApprovedPartner, PublicTokenThrottle
from points import services as points
from points.models import PointsTransaction

from . import services
from .models import Booking, BookingEvent
from config.i18n import L

S = Booking.Status


def booking_out(b: Booking) -> dict:
    tour = b.offer.tour
    return {
        "id": str(b.id), "number": b.public_number,
        "tourSlug": tour.slug, "tourTitle": tour.l10n("title"), "bring": tour.l10n_lines("bring"),
        "offerId": str(b.offer_id), "brand": b.offer.display_brand,
        "date": b.tour_date.isoformat(), "pickupTime": b.pickup_display,
        "adults": b.adults, "children": b.children, "infants": b.infants,
        "leadName": b.lead_name, "phone": b.phone, "whatsapp": b.whatsapp,
        "hotel": b.hotel_name, "hotelId": b.hotel_id or "", "room": b.room,
        "touristLanguage": b.tourist_language, "requests": b.requests,
        "status": b.status, "payment": b.payment_status, "paymentMethod": b.payment_method,
        "currency": b.currency, "partnerTotal": num(b.partner_total), "pointsUsed": b.points_used, "amountDue": num(b.amount_due),
        "cancellation": b.cancellation_snapshot, "createdAt": timezone.localdate(b.created_at).isoformat(),
        # The voucher exists only once the seat is confirmed.
        "voucherToken": b.voucher_token if b.has_voucher else "",
        "canCancel": b.status in (S.PENDING, S.CONFIRMED, S.MODIFIED) and b.tour_date >= timezone.localdate(),
    }


def own(request):
    """Every partner query starts here: a partner can only ever reach their own bookings."""
    return Booking.objects.filter(partner=request.user).select_related("offer__tour", "hotel")


class GuestsIn(serializers.Serializer):
    offer = serializers.UUIDField()
    adults = serializers.IntegerField(min_value=1, max_value=40)
    children = serializers.IntegerField(min_value=0, max_value=40, default=0)
    infants = serializers.IntegerField(min_value=0, max_value=10, default=0)
    usePoints = serializers.BooleanField(default=False)


class BookingIn(GuestsIn):
    date = serializers.DateField()
    leadName = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=30)
    whatsapp = serializers.CharField(max_length=30, required=False, allow_blank=True)
    hotel = serializers.CharField(max_length=200, required=False, allow_blank=True)
    hotelId = serializers.CharField(max_length=40, required=False, allow_blank=True)
    room = serializers.CharField(max_length=20, required=False, allow_blank=True)
    touristLanguage = serializers.RegexField(r"^[a-z]{2}$", default="ru")
    requests = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    paymentMethod = serializers.ChoiceField(choices=Booking.Method.values)


@api_view(["POST"])
@permission_classes([IsApprovedPartner])
def quote(request):
    """What a booking would cost. The same code computes the real booking, so the screen and the server always agree."""
    s = GuestsIn(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    offer = services.offer_for_booking(d["offer"])
    q, used = services.price_for(offer, request.user, d["adults"], d["children"], d["infants"], d["usePoints"])
    return Response({
        "currency": q.price.currency, "subtotal": num(q.partner_total), "pointsUsed": used, "total": num(q.partner_total - used),
        "pointsAvailable": points.summary(request.user)["available"], "pointsMax": points.redeemable(request.user, q.margin),
    })


@api_view(["GET", "POST"])
@permission_classes([IsApprovedPartner])
def bookings(request):
    if request.method == "POST":
        s = BookingIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        booking = services.create_booking(request.user, {
            "offer": d["offer"], "date": d["date"], "adults": d["adults"], "children": d["children"], "infants": d["infants"],
            "lead_name": d["leadName"], "phone": d["phone"], "whatsapp": d.get("whatsapp", ""),
            "hotel": d.get("hotel", ""), "hotel_id": d.get("hotelId", ""), "room": d.get("room", ""),
            "tourist_language": d["touristLanguage"], "requests": d.get("requests", ""),
            "payment_method": d["paymentMethod"], "use_points": d["usePoints"],
        })
        return Response(booking_out(own(request).get(pk=booking.pk)), status=201)
    return Response([booking_out(b) for b in own(request).order_by("-tour_date", "-created_at")])


def _own_or_404(request, pk) -> Booking:
    b = own(request).filter(pk=pk).first()
    if b is None:
        raise Http404
    return b


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def booking_detail(request, pk):
    return Response(booking_out(_own_or_404(request, pk)))


@api_view(["POST"])
@permission_classes([IsApprovedPartner])
def booking_cancel(request, pk):
    b = _own_or_404(request, pk)
    services.cancel_by_partner(b, request.user, str(request.data.get("reason", ""))[:255])
    return Response(booking_out(own(request).get(pk=b.pk)))


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def feed(request):
    """The dashboard's notifications: the latest changes to the partner's bookings and Points."""
    items = []
    for e in BookingEvent.objects.filter(booking__partner=request.user).select_related("booking")[:8]:
        items.append({"at": e.at.isoformat(), "kind": e.field, "value": e.new, "number": e.booking.public_number, "bookingId": str(e.booking_id)})
    for t in PointsTransaction.objects.filter(user=request.user)[:8]:
        items.append({"at": t.created_at.isoformat(), "kind": "points", "value": t.status, "amount": t.amount, "number": t.description})
    items.sort(key=lambda x: x["at"], reverse=True)
    return Response(items[:8])


# --- Public pages opened by a link: no account, the token is the key -------------------------------------------------

@api_view(["GET"])
@permission_classes([permissions.AllowAny])
@throttle_classes([PublicTokenThrottle])
def voucher_check(request, token):
    """What the QR on a voucher opens: enough to check the voucher at boarding, without the tourist's contacts."""
    b = Booking.objects.select_related("offer__tour").filter(voucher_token=token).first()
    if b is None:
        raise Http404
    return Response({
        "number": b.public_number, "tourTitle": b.offer.tour.l10n("title"), "date": b.tour_date.isoformat(),
        "pickupTime": b.pickup_display, "adults": b.adults, "children": b.children, "infants": b.infants,
        "status": b.status, "valid": b.has_voucher,
    })


def _confirmation_out(conf) -> dict:
    b = conf.booking
    state = "open" if conf.is_open else (conf.response or "expired")
    out = {"state": state, "number": b.public_number, "tourTitle": b.offer.tour.l10n("title"), "date": b.tour_date.isoformat()}
    if state == "open":
        # Only what the pickup needs. The partner's name and contacts are never here.
        out.update({
            "brand": b.offer.display_brand, "pickupTime": b.pickup_display,
            "adults": b.adults, "children": b.children, "infants": b.infants,
            "leadName": b.lead_name, "phone": b.phone, "whatsapp": b.whatsapp,
            "hotel": b.hotel_name, "room": b.room,
            "district": b.hotel.district.l10n("name") if b.hotel_id and b.hotel.district_id else None,
            "touristLanguage": b.tourist_language, "requests": b.requests,
            "payment": b.payment_status, "expiresAt": conf.expires_at.isoformat(),
        })
    return out


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([PublicTokenThrottle])
def organizer_confirm(request, token):
    conf = services.find_confirmation(token)
    if conf is None:
        raise Http404
    if request.method == "POST":
        accept = request.data.get("accept")
        if not isinstance(accept, bool):
            return Response({"code": "validation", "detail": "accept: true или false."}, status=400)
        reason = str(request.data.get("reason", "")).strip()
        if not accept and not reason:
            return Response({"code": "validation", "detail": L("Укажите причину отказа.", "Ret nedenini yazın.", "Give the reason for declining."), "fields": {"reason": L("Укажите причину отказа.", "Ret nedenini yazın.", "Give the reason for declining.")}}, status=400)
        services.answer_confirmation(conf, accept, reason)
        conf = services.find_confirmation(token)
    return Response(_confirmation_out(conf))
