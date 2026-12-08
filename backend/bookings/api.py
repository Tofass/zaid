from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.auth import IsApprovedPartner
from catalog.models import Setting

from .models import Booking, BookingStatus as S, PaymentMethod
from .services import BookingError, create_booking, move

PARTNER_CANCELLABLE = {S.PENDING, S.CONFIRMED, S.MODIFIED}


class BookingIn(serializers.Serializer):
    offer_id = serializers.CharField(max_length=60)
    tour_date = serializers.DateField()
    adults = serializers.IntegerField(min_value=1, max_value=60)
    children = serializers.IntegerField(min_value=0, max_value=60, default=0)
    infants = serializers.IntegerField(min_value=0, max_value=20, default=0)
    lead_name = serializers.CharField(max_length=160)
    tourist_phone = serializers.CharField(max_length=32)
    tourist_whatsapp = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    hotel_id = serializers.CharField(max_length=40, required=False, allow_blank=True)
    hotel_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    room = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    tourist_language = serializers.CharField(max_length=8, required=False, allow_blank=True, default="")
    special_requests = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    points = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=0)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices, default=PaymentMethod.PAY_ON_TOUR)


def booking_payload(b: Booking, full=False) -> dict:
    data = {
        "id": str(b.id),
        "number": b.number,
        "tourSlug": b.offer.tour_id,
        "offerId": b.offer_id,
        "brand": b.offer.display_brand,
        "date": b.tour_date.isoformat(),
        "pickupTime": b.pickup_time,
        "adults": b.adults,
        "children": b.children,
        "infants": b.infants,
        "leadName": b.lead_name,
        "phone": b.tourist_phone,
        "whatsapp": b.tourist_whatsapp,
        "hotel": b.hotel_name,
        "hotelId": b.hotel_id,
        "room": b.room,
        "touristLanguage": b.tourist_language,
        "status": b.status,
        "payment": b.payment_status,
        "paymentMethod": b.payment_method,
        "currency": b.currency,
        "partnerTotal": float(b.partner_total),
        "pointsUsed": float(b.points_used),
        "amountDue": float(b.amount_due),
        "createdAt": b.created_at.isoformat(),
        "canCancel": b.status in PARTNER_CANCELLABLE,
    }
    if full:
        v = getattr(b, "voucher", None)
        data["lines"] = b.price_lines
        data["cancellation"] = b.cancellation_snapshot
        data["specialRequests"] = b.special_requests
        data["voucher"] = v and not v.revoked_at and b.status in (S.CONFIRMED, S.MODIFIED, S.COMPLETED) and {"verifyUrl": v.verify_url, "version": v.version}
        data["history"] = [{"field": h.field, "to": h.to_status, "at": h.at.isoformat()} for h in b.history.all()]
    return data


def error(e: BookingError):
    body = {"error": e.code}
    if e.field:
        body["field"] = e.field
    return Response(body, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET", "POST"])
@permission_classes([IsApprovedPartner])
def bookings(request):
    if request.method == "GET":
        qs = Booking.objects.filter(partner=request.user).select_related("offer").order_by("-tour_date", "-created_at")
        return Response([booking_payload(b) for b in qs])
    s = BookingIn(data=request.data)
    s.is_valid(raise_exception=True)
    try:
        b = create_booking(request.user, s.validated_data)
    except BookingError as e:
        return error(e)
    return Response(booking_payload(b, full=True), status=status.HTTP_201_CREATED)


def own(request, pk):
    # Always filter by owner: another partner's booking id answers 404, not 403.
    return Booking.objects.select_related("offer", "voucher").prefetch_related("history").filter(partner=request.user, pk=pk).first()


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def booking_detail(request, pk):
    b = own(request, pk)
    return Response(booking_payload(b, full=True)) if b else Response({"error": "not_found"}, status=404)


@api_view(["POST"])
@permission_classes([IsApprovedPartner])
def booking_cancel(request, pk):
    b = own(request, pk)
    if not b:
        return Response({"error": "not_found"}, status=404)
    if b.status not in PARTNER_CANCELLABLE:
        return Response({"error": "cannot_cancel"}, status=400)
    try:
        b = move(b, "status", S.CANCELLED_BY_PARTNER, by=request.user, actor_label="partner", reason=str(request.data.get("reason", ""))[:500])
    except BookingError as e:
        return error(e)
    return Response(booking_payload(own(request, pk), full=True))


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def points_limit(request):
    """Settings the booking form needs to show the Points cap before submitting."""
    return Response({"maxSharePct": float(Setting.decimal("points_max_share_of_booking_pct"))})

