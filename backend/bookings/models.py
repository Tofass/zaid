import secrets
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class Booking(models.Model):
    """Two independent state machines: what happens to the seat (status) and what happens to the money (payment)."""

    class Status(models.TextChoices):
        PENDING = "pending_confirmation", "Ждёт подтверждения"
        CONFIRMED = "confirmed", "Подтверждена"
        MODIFIED = "modified", "Изменена"
        COMPLETED = "completed", "Завершена"
        CANCELLED_BY_PARTNER = "cancelled_by_partner", "Отменена партнёром"
        CANCELLED_BY_ORGANIZER = "cancelled_by_organizer", "Отменена организатором"
        NO_SHOW = "no_show", "Турист не пришёл"
        DISPUTED = "disputed", "Спор"

    class Payment(models.TextChoices):
        UNPAID = "unpaid", "Не оплачена"
        PENDING = "pending", "Проверяем оплату"
        PAID = "paid", "Оплачена"
        PAY_ON_TOUR = "pay_on_tour", "Оплата на туре"
        REFUNDED = "refunded", "Возврат"
        PARTIALLY_REFUNDED = "partially_refunded", "Частичный возврат"

    class Method(models.TextChoices):
        PAY_ON_TOUR = "pay_on_tour", "Организатору в день тура"
        BANK_TRANSFER = "bank_transfer", "Банковский перевод"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    public_number = models.CharField("номер", max_length=20, unique=True, editable=False)
    partner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="bookings", verbose_name="партнёр")
    offer = models.ForeignKey("catalog.Offer", on_delete=models.PROTECT, related_name="bookings", verbose_name="предложение")
    tour_date = models.DateField("дата тура")
    pickup_time = models.CharField("время сбора", max_length=20, blank=True, help_text="Точное время для этого отеля. Пока пусто, в ваучере стоит общее окно сбора тура.")
    adults = models.PositiveSmallIntegerField("взрослых")
    children = models.PositiveSmallIntegerField("детей", default=0)
    infants = models.PositiveSmallIntegerField("младенцев", default=0)
    lead_name = models.CharField("главный турист", max_length=120)
    phone = models.CharField("телефон туриста", max_length=30)
    whatsapp = models.CharField("WhatsApp туриста", max_length=30, blank=True)
    hotel = models.ForeignKey("catalog.Hotel", null=True, blank=True, on_delete=models.SET_NULL, verbose_name="отель из списка")
    hotel_name = models.CharField("отель", max_length=200, help_text="Как было в момент брони; для отелей вне списка — как назвал гид.")
    room = models.CharField("комната", max_length=20, blank=True)
    tourist_language = models.CharField("язык туриста", max_length=5, default="ru")
    requests = models.TextField("пожелания", blank=True)

    status = models.CharField("статус брони", max_length=24, choices=Status.choices, default=Status.PENDING)
    payment_status = models.CharField("статус оплаты", max_length=20, choices=Payment.choices, default=Payment.UNPAID)
    payment_method = models.CharField("способ оплаты", max_length=16, choices=Method.choices)

    # Snapshot: fixed when the booking is created and never recalculated.
    currency = models.CharField("валюта", max_length=3, default="EUR")
    price_adult = models.DecimalField("цена, взрослый", max_digits=12, decimal_places=2)
    price_child = models.DecimalField("цена, ребёнок", max_digits=12, decimal_places=2)
    price_infant = models.DecimalField("цена, младенец", max_digits=12, decimal_places=2)
    net_total = models.DecimalField("оптовая сумма", max_digits=12, decimal_places=2)
    partner_total = models.DecimalField("партнёрская сумма", max_digits=12, decimal_places=2)
    points_used = models.PositiveIntegerField("списано Points", default=0)
    amount_due = models.DecimalField("к оплате", max_digits=12, decimal_places=2)
    cancellation_snapshot = models.JSONField("условия отмены на момент брони", default=dict)

    voucher_token = models.CharField(max_length=43, unique=True, editable=False)
    created_at = models.DateTimeField("создана", default=timezone.now)

    class Meta:
        verbose_name = "бронь"
        verbose_name_plural = "брони"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["partner", "-tour_date"]), models.Index(fields=["status", "tour_date"])]

    def __str__(self):
        return self.public_number

    def save(self, *args, **kwargs):
        if not self.voucher_token:
            self.voucher_token = secrets.token_urlsafe(32)
        super().save(*args, **kwargs)

    @property
    def has_voucher(self) -> bool:
        return self.status in (self.Status.CONFIRMED, self.Status.MODIFIED, self.Status.COMPLETED)

    @property
    def pickup_display(self) -> str:
        return self.pickup_time or (self.hotel.pickup_time if self.hotel_id and self.hotel.pickup_time else "") or self.offer.tour.pickup_window


class BookingEvent(models.Model):
    """History of both state machines: who changed what, when and why."""

    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="events", verbose_name="бронь")
    field = models.CharField("что", max_length=10, choices=[("status", "Статус брони"), ("payment", "Статус оплаты")])
    old = models.CharField("было", max_length=24, blank=True)
    new = models.CharField("стало", max_length=24)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", verbose_name="кто")
    actor_label = models.CharField("кто (текстом)", max_length=40, blank=True)
    reason = models.CharField("причина", max_length=255, blank=True)
    at = models.DateTimeField("когда", default=timezone.now)

    class Meta:
        verbose_name = "событие брони"
        verbose_name_plural = "история брони"
        ordering = ["-at", "-id"]


class OrganizerConfirmation(models.Model):
    """A one-time link sent to the organiser: confirm or decline one booking, no login. Only the hash is stored."""

    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="confirmations", verbose_name="бронь")
    token_hash = models.CharField(max_length=64, unique=True, editable=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", verbose_name="кто создал")
    created_at = models.DateTimeField("создана", default=timezone.now)
    expires_at = models.DateTimeField("действует до")
    responded_at = models.DateTimeField("ответ получен", null=True, blank=True)
    response = models.CharField("ответ", max_length=10, blank=True, choices=[("confirmed", "Подтвердил"), ("declined", "Отклонил")])
    reason = models.CharField("причина отказа", max_length=255, blank=True)

    class Meta:
        verbose_name = "ссылка организатору"
        verbose_name_plural = "ссылки организаторам"
        ordering = ["-created_at"]

    @property
    def is_open(self) -> bool:
        return self.responded_at is None and self.expires_at > timezone.now()
