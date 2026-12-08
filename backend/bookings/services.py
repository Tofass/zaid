"""Booking rules: creation with a price snapshot, the two status machines, Points earn and reversal.

Every status change goes through `move()`; nothing else writes `status` or `payment_status`.
"""
from datetime import timedelta
from decimal import ROUND_DOWN, Decimal

from django.db import transaction
from django.utils import timezone

from accounts.models import AuditLog, Referral, User
from catalog.models import Hotel, Setting, TourOffer
from catalog.pricing import quote
from points.models import PointsTransaction, balance

from .models import Booking, BookingStatus as S, BookingStatusHistory, OrganizerConfirmation, PaymentStatus as P, Voucher

BOOKING_FLOW = {
    S.PENDING: {S.CONFIRMED, S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER},
    S.CONFIRMED: {S.MODIFIED, S.COMPLETED, S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER, S.NO_SHOW, S.DISPUTED},
    S.MODIFIED: {S.CONFIRMED, S.COMPLETED, S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER, S.NO_SHOW, S.DISPUTED},
    S.COMPLETED: {S.DISPUTED},
    S.DISPUTED: {S.COMPLETED, S.CANCELLED_BY_ORGANIZER},
    S.CANCELLED_BY_PARTNER: set(),
    S.CANCELLED_BY_ORGANIZER: set(),
    S.NO_SHOW: {S.DISPUTED},
}
PAYMENT_FLOW = {
    P.UNPAID: {P.PENDING, P.PAID, P.PAY_ON_TOUR},
    P.PAY_ON_TOUR: {P.PAID, P.UNPAID},
    P.PENDING: {P.PAID, P.UNPAID},
    P.PAID: {P.PARTIALLY_REFUNDED, P.REFUNDED},
    P.PARTIALLY_REFUNDED: {P.REFUNDED},
    P.REFUNDED: set(),
}
CANCELLED = {S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER}


class BookingError(Exception):
    def __init__(self, code: str, field: str | None = None):
        super().__init__(code)
        self.code = code
        self.field = field


def allowed(field: str, current: str) -> set:
    return (BOOKING_FLOW if field == "status" else PAYMENT_FLOW).get(current, set())


@transaction.atomic
def move(booking: Booking, field: str, to: str, *, by=None, actor_label: str = "", reason: str = "") -> Booking:
    booking = Booking.objects.select_for_update().get(pk=booking.pk)
    current = getattr(booking, field)
    if to == current:
        return booking
    if to not in allowed(field, current):
        raise BookingError(f"transition_not_allowed:{current}->{to}", field)
    setattr(booking, field, to)
    booking.save(update_fields=[field, "updated_at"])
    BookingStatusHistory.objects.create(booking=booking, field=field, from_status=current, to_status=to, changed_by=by, actor_label=actor_label, reason=reason)
    AuditLog.write(by, f"booking.{field}", booking, {field: current}, {field: to, "reason": reason})

    if field == "status":
        if to == S.CONFIRMED:
            Voucher.objects.get_or_create(booking=booking)
        if to in CANCELLED:
            _reverse_redeem(booking, by)
            Voucher.objects.filter(booking=booking, revoked_at__isnull=True).update(revoked_at=timezone.now())
        if to == S.COMPLETED:
            _earn_referral(booking)
        if to == S.DISPUTED:
            _hold_referral(booking)
    if field == "payment_status" and to == P.REFUNDED:
        _clawback(booking, by)
    return booking


def max_points(partner_total: Decimal, net_total: Decimal) -> Decimal:
    """Points may cover a share of the booking, and never more than our margin, so a booking never loses money."""
    share = partner_total * Setting.decimal("points_max_share_of_booking_pct") / 100
    return max(Decimal("0"), min(share, partner_total - net_total)).quantize(Decimal("0.01"), ROUND_DOWN)


@transaction.atomic
def create_booking(partner: User, data: dict) -> Booking:
    offer = TourOffer.objects.select_related("tour").filter(pk=data["offer_id"], status=TourOffer.Status.ACTIVE, tour__status="published").first()
    if not offer:
        raise BookingError("offer_unavailable", "offer_id")
    day = data["tour_date"]
    if day < timezone.localdate():
        raise BookingError("date_in_past", "tour_date")
    if day.isoweekday() % 7 not in offer.days_of_week:
        raise BookingError("tour_not_on_this_day", "tour_date")
    adults, children, infants = data["adults"], data.get("children", 0), data.get("infants", 0)
    if adults < 1:
        raise BookingError("need_one_adult", "adults")

    q = quote(offer, partner, day)
    lines = [
        {"kind": k, "qty": n, "unit": str(q.partner[k]), "net": str(q.net[k])}
        for k, n in (("adult", adults), ("child", children), ("infant", infants)) if n
    ]
    partner_total = sum((q.partner[line["kind"]] * line["qty"] for line in lines), Decimal("0"))
    net_total = sum((q.net[line["kind"]] * line["qty"] for line in lines), Decimal("0"))

    hotel = None
    if data.get("hotel_id"):
        hotel = Hotel.objects.filter(pk=data["hotel_id"], resort=offer.tour.resort_id).first()
        if not hotel:
            raise BookingError("hotel_not_in_resort", "hotel_id")
    hotel_name = hotel.name if hotel else (data.get("hotel_name") or "").strip()
    if not hotel_name:
        raise BookingError("hotel_required", "hotel_name")

    # Lock the partner row so two bookings at once cannot spend the same Points.
    User.objects.select_for_update().get(pk=partner.pk)
    want = Decimal(data.get("points", 0) or 0).quantize(Decimal("0.01"), ROUND_DOWN)
    if want < 0:
        raise BookingError("points_invalid", "points")
    if want > min(balance(partner), max_points(partner_total, net_total)):
        raise BookingError("points_over_limit", "points")

    booking = Booking.objects.create(
        partner=partner, offer=offer, tour_date=day, adults=adults, children=children, infants=infants,
        lead_name=data["lead_name"].strip(), tourist_phone=data["tourist_phone"].strip(), tourist_whatsapp=data.get("tourist_whatsapp", "").strip(),
        hotel=hotel, hotel_name=hotel_name, room=data.get("room", "").strip(),
        tourist_language=data.get("tourist_language", ""), special_requests=data.get("special_requests", "").strip(),
        pickup_time=offer.pickup_window,
        payment_method=data.get("payment_method", "pay_on_tour"),
        payment_status=P.PAY_ON_TOUR if data.get("payment_method", "pay_on_tour") == "pay_on_tour" else P.UNPAID,
        currency=q.currency, net_total=net_total, partner_total=partner_total, points_used=want, amount_due=partner_total - want,
        price_lines=lines, markup_pct=q.markup_pct, pricing_rule_id=q.rule_id, net_price_id=q.net_price_id,
        cancellation_snapshot=offer.cancellation,
    )
    BookingStatusHistory.objects.create(booking=booking, to_status=booking.status, changed_by=partner, actor_label="partner")
    if want:
        PointsTransaction.objects.create(user=partner, amount=-want, type=PointsTransaction.Type.REDEEM, status=PointsTransaction.Status.USED, source_booking=booking, description=booking.number)
    return booking


def organizer_link(booking: Booking, by=None) -> str:
    ttl = timedelta(hours=int(Setting.get("organizer_link_ttl_hours")))
    return OrganizerConfirmation.issue(booking, ttl, by)


@transaction.atomic
def organizer_respond(link: OrganizerConfirmation, response: str, reason: str = "", pickup_time: str = "") -> Booking:
    link = OrganizerConfirmation.objects.select_for_update().get(pk=link.pk)
    if not link.usable:
        raise BookingError("link_used_or_expired")
    b = link.booking
    if response == "confirm":
        if pickup_time:
            Booking.objects.filter(pk=b.pk).update(pickup_time=pickup_time[:20])
        b = move(b, "status", S.CONFIRMED, actor_label="organizer link", reason=reason)
    elif response == "decline":
        if not reason.strip():
            raise BookingError("reason_required", "reason")
        b = move(b, "status", S.CANCELLED_BY_ORGANIZER, actor_label="organizer link", reason=reason)
    else:
        raise BookingError("bad_response")
    link.responded_at = timezone.now()
    link.response, link.reason, link.pickup_time = response, reason, pickup_time
    link.save()
    return b


# Points side effects -------------------------------------------------------

def _reverse_redeem(booking, by):
    spent = booking.points_used
    if spent and not PointsTransaction.objects.filter(type=PointsTransaction.Type.REVERSAL, source_booking=booking, user=booking.partner).exists():
        PointsTransaction.objects.create(user=booking.partner, amount=spent, type=PointsTransaction.Type.REVERSAL, source_booking=booking, description=booking.number, created_by=by)


def _earn_referral(booking):
    ref = Referral.objects.filter(referred=booking.partner).select_related("referrer").first()
    if not ref or booking.margin <= 0:
        return
    amount = (booking.margin * Setting.decimal("referral_points_pct_of_margin") / 100).quantize(Decimal("0.01"), ROUND_DOWN)
    if amount <= 0:
        return
    now = timezone.now()
    PointsTransaction.objects.get_or_create(
        type=PointsTransaction.Type.REFERRAL_EARN, source_booking=booking, user=ref.referrer,
        defaults={
            "amount": amount, "status": PointsTransaction.Status.PENDING, "source_referral": ref,
            "activates_at": now + timedelta(days=int(Setting.get("points_hold_days"))),
            "expires_at": now + timedelta(days=int(Setting.get("points_lifetime_days"))),
            "description": booking.number,
        },
    )


def _hold_referral(booking):
    """A dispute cancels referral Points that are still on hold; active ones are clawed back on refund."""
    PointsTransaction.objects.filter(type=PointsTransaction.Type.REFERRAL_EARN, source_booking=booking, activates_at__gt=timezone.now()).update(status=PointsTransaction.Status.CANCELLED)


def _clawback(booking, by):
    for earn in PointsTransaction.objects.filter(type=PointsTransaction.Type.REFERRAL_EARN, source_booking=booking).exclude(status=PointsTransaction.Status.CANCELLED):
        if earn.activates_at and earn.activates_at > timezone.now():
            earn.status = PointsTransaction.Status.CANCELLED
            earn.save(update_fields=["status"])
        else:
            PointsTransaction.objects.get_or_create(
                type=PointsTransaction.Type.REFUND_CLAWBACK, source_booking=booking, user=earn.user,
                defaults={"amount": -earn.amount, "description": booking.number, "created_by": by},
            )
