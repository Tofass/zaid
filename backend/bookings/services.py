"""All booking state changes. Views and the admin call these; nothing else writes status fields."""
import hashlib
import secrets
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from catalog import pricing
from catalog.models import Hotel, Offer, PlatformSettings, Tour
from points import services as points

from .models import Booking, BookingEvent, OrganizerConfirmation
from config.i18n import L

S, P = Booking.Status, Booking.Payment


class BookingError(Exception):
    """A rule was broken. `code` is stable for the frontend, `field` names the form field when there is one."""

    def __init__(self, code: str, message: str, field: str | None = None):
        super().__init__(message)
        self.code, self.message, self.field = code, message, field


STATUS_MOVES: dict[str, set[str]] = {
    S.PENDING: {S.CONFIRMED, S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER},
    S.CONFIRMED: {S.MODIFIED, S.COMPLETED, S.NO_SHOW, S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER, S.DISPUTED},
    S.MODIFIED: {S.CONFIRMED, S.COMPLETED, S.NO_SHOW, S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER, S.DISPUTED},
    S.COMPLETED: {S.DISPUTED},
    S.NO_SHOW: {S.DISPUTED},
    S.DISPUTED: {S.COMPLETED, S.CANCELLED_BY_ORGANIZER, S.NO_SHOW},
    S.CANCELLED_BY_PARTNER: set(),
    S.CANCELLED_BY_ORGANIZER: set(),
}
PAYMENT_MOVES: dict[str, set[str]] = {
    P.UNPAID: {P.PENDING, P.PAID, P.PAY_ON_TOUR},
    P.PENDING: {P.PAID, P.UNPAID},
    P.PAY_ON_TOUR: {P.PAID, P.UNPAID},
    P.PAID: {P.REFUNDED, P.PARTIALLY_REFUNDED},
    P.PARTIALLY_REFUNDED: {P.REFUNDED},
    P.REFUNDED: set(),
}
CANCELLED = (S.CANCELLED_BY_PARTNER, S.CANCELLED_BY_ORGANIZER)


def _new_number() -> str:
    # Random, not a counter: a partner cannot guess how many bookings exist or walk through neighbours' numbers.
    return f"{PlatformSettings.load().booking_prefix}-{timezone.localdate():%y}-{secrets.randbelow(900000) + 100000}"


def offer_for_booking(offer_id) -> Offer:
    try:
        return Offer.objects.select_related("tour", "organizer").get(pk=offer_id, active=True, tour__status=Tour.Status.PUBLISHED)
    except (Offer.DoesNotExist, ValueError, TypeError):
        raise BookingError("offer_unavailable", L("Это предложение больше не продаётся.", "Bu teklif artık satışta değil.", "This offer is no longer on sale."), "offer")


def price_for(offer: Offer, partner, adults: int, children: int, infants: int, use_points: bool):
    q = pricing.PriceBook(partner).quote(offer, adults, children, infants)
    if q is None:
        raise BookingError("no_price", L("У предложения ещё нет цены.", "Bu teklifin henüz fiyatı yok.", "This offer has no price yet."), "offer")
    used = points.redeemable(partner, q.margin) if use_points else 0
    return q, used


@transaction.atomic
def create_booking(partner, data: dict) -> Booking:
    # Lock the partner row: two bookings sent at once cannot both spend the same Points.
    get_user_model().objects.select_for_update().get(pk=partner.pk)
    offer = offer_for_booking(data["offer"])
    tour = offer.tour
    day = data["date"]
    if day < timezone.localdate():
        raise BookingError("date_past", L("Эта дата уже прошла.", "Bu tarih geçti.", "This date has passed."), "date")
    if (day.isoweekday() % 7) not in tour.days:
        raise BookingError("date_no_tour", L("В этот день тур не проводится.", "Tur bu gün düzenlenmiyor.", "The tour does not run on this day."), "date")

    hotel = None
    if data.get("hotel_id"):
        hotel = Hotel.objects.filter(pk=data["hotel_id"], resort=tour.resort, active=True).first()
        if hotel is None:
            raise BookingError("hotel_unknown", L("Такого отеля нет в списке курорта.", "Bu otel bölge listesinde yok.", "This hotel is not in the resort's list."), "hotel")
    hotel_name = hotel.name if hotel else data.get("hotel", "").strip()
    if not hotel_name:
        raise BookingError("hotel_required", L("Укажите отель.", "Oteli belirtin.", "Enter the hotel."), "hotel")

    q, used = price_for(offer, partner, data["adults"], data["children"], data["infants"], data.get("use_points", False))
    method = data["payment_method"]
    fields = dict(
        partner=partner, offer=offer, tour_date=day,
        adults=data["adults"], children=data["children"], infants=data["infants"],
        lead_name=data["lead_name"].strip(), phone=data["phone"].strip(), whatsapp=data.get("whatsapp", "").strip(),
        hotel=hotel, hotel_name=hotel_name, room=data.get("room", "").strip(),
        tourist_language=data.get("tourist_language", "ru"), requests=data.get("requests", "").strip(),
        payment_method=method, payment_status=P.PAY_ON_TOUR if method == Booking.Method.PAY_ON_TOUR else P.UNPAID,
        price_adult=q.price.adult, price_child=q.price.child, price_infant=q.price.infant,
        net_total=q.net_total, partner_total=q.partner_total, points_used=used, amount_due=q.partner_total - Decimal(used),
        cancellation_snapshot=offer.l10n("cancellation"),
    )
    for _ in range(8):
        try:
            with transaction.atomic():
                booking = Booking.objects.create(public_number=_new_number(), **fields)
            break
        except IntegrityError:
            continue
    else:
        raise BookingError("number_busy", L("Не получилось выдать номер брони, попробуйте ещё раз.", "Rezervasyon numarası verilemedi, tekrar deneyin.", "Could not issue a booking number, try again."))
    BookingEvent.objects.create(booking=booking, field="status", new=booking.status, actor=partner)
    points.redeem(booking, used)
    return booking


@transaction.atomic
def set_status(booking: Booking, new: str, *, actor=None, actor_label: str = "", reason: str = "") -> Booking:
    booking = Booking.objects.select_for_update().get(pk=booking.pk)
    old = booking.status
    if new == old:
        return booking
    if new not in STATUS_MOVES.get(old, set()):
        raise BookingError("bad_transition", f"Нельзя перевести бронь из «{S(old).label}» в «{S(new).label}».")
    if new in (S.COMPLETED, S.NO_SHOW) and booking.tour_date > timezone.localdate():
        raise BookingError("too_early", "Тур ещё не состоялся: отметить его можно в день тура или позже.")
    booking.status = new
    booking.save(update_fields=["status"])
    BookingEvent.objects.create(booking=booking, field="status", old=old, new=new, actor=actor, actor_label=actor_label, reason=reason)
    if new in CANCELLED:
        points.on_booking_cancelled(booking, actor)
    elif new == S.COMPLETED:
        points.on_booking_completed(booking)
    return booking


@transaction.atomic
def set_payment(booking: Booking, new: str, *, actor=None, reason: str = "") -> Booking:
    booking = Booking.objects.select_for_update().get(pk=booking.pk)
    old = booking.payment_status
    if new == old:
        return booking
    if new not in PAYMENT_MOVES.get(old, set()):
        raise BookingError("bad_transition", f"Нельзя перевести оплату из «{P(old).label}» в «{P(new).label}».")
    booking.payment_status = new
    booking.save(update_fields=["payment_status"])
    BookingEvent.objects.create(booking=booking, field="payment", old=old, new=new, actor=actor, reason=reason)
    if new == P.REFUNDED:
        points.on_booking_cancelled(booking, actor)
    return booking


def cancel_by_partner(booking: Booking, partner, reason: str = "") -> Booking:
    if booking.tour_date < timezone.localdate():
        raise BookingError("too_late", L("Тур уже прошёл, отменить бронь нельзя.", "Tur geçti, rezervasyon iptal edilemez.", "The tour has passed; the booking cannot be cancelled."))
    return set_status(booking, S.CANCELLED_BY_PARTNER, actor=partner, reason=reason)


# --- Organiser magic link -------------------------------------------------------------------------------------------

def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def frontend_url(request=None) -> str:
    if settings.FRONTEND_URL:
        return settings.FRONTEND_URL
    return request.build_absolute_uri("/").rstrip("/") if request is not None else ""


def create_organizer_link(booking: Booking, actor=None, request=None) -> str:
    """Returns the link once. Earlier unanswered links for the booking stop working."""
    if booking.status != S.PENDING:
        raise BookingError("not_pending", "Ссылка нужна только для брони, которая ждёт подтверждения.")
    token = secrets.token_urlsafe(32)
    booking.confirmations.filter(responded_at__isnull=True).update(expires_at=timezone.now())
    OrganizerConfirmation.objects.create(
        booking=booking, token_hash=_hash(token), created_by=actor,
        expires_at=timezone.now() + timedelta(hours=PlatformSettings.load().organizer_link_hours),
    )
    return f"{frontend_url(request)}/{booking.offer.organizer.language}/o/?t={token}"


def find_confirmation(token: str) -> OrganizerConfirmation | None:
    return OrganizerConfirmation.objects.select_related("booking__offer__tour", "booking__offer__organizer", "booking__hotel__district").filter(token_hash=_hash(token or "")).first()


@transaction.atomic
def answer_confirmation(conf: OrganizerConfirmation, accept: bool, reason: str = "") -> Booking:
    conf = OrganizerConfirmation.objects.select_for_update().get(pk=conf.pk)
    if not conf.is_open:
        raise BookingError("link_closed", L("Ссылка уже использована или истекла.", "Bağlantı kullanılmış veya süresi dolmuş.", "The link has been used or has expired."))
    booking = set_status(
        conf.booking, S.CONFIRMED if accept else S.CANCELLED_BY_ORGANIZER,
        actor_label="организатор по ссылке", reason="" if accept else reason[:255],
    )
    conf.responded_at, conf.response, conf.reason = timezone.now(), "confirmed" if accept else "declined", "" if accept else reason[:255]
    conf.save(update_fields=["responded_at", "response", "reason"])
    return booking
