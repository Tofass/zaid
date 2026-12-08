import secrets
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from accounts.models import AuthToken


class BookingStatus(models.TextChoices):
    PENDING = "pending_confirmation", "Ждёт подтверждения"
    CONFIRMED = "confirmed", "Подтверждена"
    MODIFIED = "modified", "Изменена"
    COMPLETED = "completed", "Тур проведён"
    CANCELLED_BY_PARTNER = "cancelled_by_partner", "Отменена партнёром"
    CANCELLED_BY_ORGANIZER = "cancelled_by_organizer", "Отменена организатором"
    NO_SHOW = "no_show", "Неявка"
    DISPUTED = "disputed", "Спор"


class PaymentStatus(models.TextChoices):
    UNPAID = "unpaid", "Не оплачена"
    PENDING = "pending", "Оплата проверяется"
    PAID = "paid", "Оплачена"
    PAY_ON_TOUR = "pay_on_tour", "Оплата на туре"
    PARTIALLY_REFUNDED = "partially_refunded", "Частичный возврат"
    REFUNDED = "refunded", "Возврат"


class PaymentMethod(models.TextChoices):
    PAY_ON_TOUR = "pay_on_tour", "Оплата организатору на туре"
    BANK_TRANSFER = "bank_transfer", "Банковский перевод"


def new_booking_number() -> str:
    """Public number like EZ-26-482915. Random, not sequential, so numbers do not reveal volume."""
    year = timezone.localdate().strftime("%y")
    while True:
        n = f"EZ-{year}-{secrets.randbelow(900000) + 100000}"
        if not Booking.objects.filter(number=n).exists():
            return n


class Booking(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    number = models.CharField("номер", max_length=20, unique=True, default=new_booking_number, editable=False)
    partner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="bookings", verbose_name="партнёр")
    offer = models.ForeignKey("catalog.TourOffer", on_delete=models.PROTECT, related_name="bookings", verbose_name="оффер")
    tour_date = models.DateField("дата тура", db_index=True)
    adults = models.PositiveSmallIntegerField(default=1)
    children = models.PositiveSmallIntegerField(default=0)
    infants = models.PositiveSmallIntegerField(default=0)
    lead_name = models.CharField("турист", max_length=160)
    tourist_phone = models.CharField("телефон туриста", max_length=32)
    tourist_whatsapp = models.CharField("WhatsApp туриста", max_length=32, blank=True)
    hotel = models.ForeignKey("catalog.Hotel", on_delete=models.PROTECT, null=True, blank=True, verbose_name="отель из списка")
    hotel_name = models.CharField("отель (как указан)", max_length=200)
    room = models.CharField("номер комнаты", max_length=20, blank=True)
    tourist_language = models.CharField("язык туриста", max_length=8, blank=True)
    special_requests = models.TextField("пожелания", blank=True)
    pickup_time = models.CharField("время сбора", max_length=20, blank=True, help_text="Уточняется организатором; до этого — окно сбора оффера")

    status = models.CharField(max_length=24, choices=BookingStatus.choices, default=BookingStatus.PENDING, db_index=True)
    payment_status = models.CharField("оплата", max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID, db_index=True)
    payment_method = models.CharField("способ оплаты", max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.PAY_ON_TOUR)

    # Snapshot, fixed when the booking is created. Later price changes never touch it.
    currency = models.CharField(max_length=3, default="EUR")
    net_total = models.DecimalField(max_digits=12, decimal_places=2)
    partner_total = models.DecimalField(max_digits=12, decimal_places=2)
    points_used = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    amount_due = models.DecimalField(max_digits=12, decimal_places=2)
    price_lines = models.JSONField(default=list)
    markup_pct = models.DecimalField(max_digits=6, decimal_places=2)
    pricing_rule_id = models.IntegerField(null=True)
    net_price_id = models.IntegerField(null=True)
    cancellation_snapshot = models.JSONField(default=dict)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "бронь"
        verbose_name_plural = "брони"
        ordering = ["tour_date", "created_at"]

    def __str__(self):
        return self.number

    @property
    def margin(self):
        return self.partner_total - self.net_total


class BookingStatusHistory(models.Model):
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="history")
    field = models.CharField(max_length=20, default="status")  # status | payment_status
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24)
    changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    actor_label = models.CharField(max_length=60, blank=True)  # "organizer link", "system"
    reason = models.TextField(blank=True)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "смена статуса"
        verbose_name_plural = "история статусов"
        ordering = ["at"]


class OrganizerConfirmation(models.Model):
    """One-time link the organiser opens to confirm or decline a booking, without logging in."""

    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="organizer_links")
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    responded_at = models.DateTimeField(null=True, blank=True)
    response = models.CharField(max_length=10, blank=True)  # confirm | decline
    reason = models.TextField(blank=True)
    pickup_time = models.CharField(max_length=20, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "ссылка организатору"
        verbose_name_plural = "ссылки организаторам"
        ordering = ["-created_at"]

    @classmethod
    def issue(cls, booking, ttl, by=None) -> str:
        raw = secrets.token_urlsafe(24)
        cls.objects.create(booking=booking, token_hash=AuthToken.hash(raw), expires_at=timezone.now() + ttl, created_by=by)
        return raw

    @classmethod
    def find(cls, raw: str):
        return cls.objects.select_related("booking__offer__tour", "booking__hotel").filter(token_hash=AuthToken.hash(raw)).first()

    @property
    def usable(self) -> bool:
        return self.responded_at is None and self.expires_at > timezone.now()


def new_qr_token() -> str:
    return secrets.token_urlsafe(18)


class Voucher(models.Model):
    booking = models.OneToOneField(Booking, on_delete=models.CASCADE, related_name="voucher")
    qr_token = models.CharField(max_length=40, unique=True, default=new_qr_token)
    version = models.PositiveSmallIntegerField(default=1)
    issued_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "ваучер"
        verbose_name_plural = "ваучеры"

    @property
    def verify_url(self) -> str:
        return f"{settings.API_URL}/v/{self.qr_token}"
