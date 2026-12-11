from django.conf import settings
from django.db import models
from django.utils import timezone


class PointsTransaction(models.Model):
    """The Points ledger. A balance is always a sum of these rows; there is no stored balance to drift."""

    class Type(models.TextChoices):
        REFERRAL_EARN = "referral_earn", "Начисление за реферала"
        MANUAL_CREDIT = "manual_credit", "Начисление вручную"
        REDEEM = "redeem", "Списание в брони"
        REVERSAL = "reversal", "Отмена операции"
        REFUND_CLAWBACK = "refund_clawback", "Возврат по брони"
        EXPIRY = "expiry", "Срок истёк"
        ADMIN_ADJUST = "admin_adjust", "Корректировка"

    class Status(models.TextChoices):
        PENDING = "pending", "Ждёт активации"
        ACTIVE = "active", "Активно"
        USED = "used", "Использовано"
        CANCELLED = "cancelled", "Отменено"
        EXPIRED = "expired", "Сгорело"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="points", verbose_name="партнёр")
    amount = models.IntegerField("Points", help_text="Плюс — начисление, минус — списание.")
    type = models.CharField("операция", max_length=20, choices=Type.choices)
    status = models.CharField("статус", max_length=10, choices=Status.choices, default=Status.ACTIVE)
    source_booking = models.ForeignKey("bookings.Booking", null=True, blank=True, on_delete=models.PROTECT, related_name="points", verbose_name="бронь")
    activates_at = models.DateTimeField("активируется", null=True, blank=True)
    description = models.CharField("комментарий", max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", verbose_name="кто создал")
    created_at = models.DateTimeField("когда", default=timezone.now)

    class Meta:
        verbose_name = "операция Points"
        verbose_name_plural = "операции Points"
        ordering = ["-created_at", "-id"]
        constraints = [
            # The same booking can never pay out (or be redeemed, or be reversed) twice for the same person.
            models.UniqueConstraint(fields=["type", "source_booking", "user"], condition=models.Q(source_booking__isnull=False), name="points_once_per_booking"),
        ]

    def __str__(self):
        return f"{self.user}: {self.amount:+d} ({self.get_type_display()})"
