"""Points are a ledger of entries, never a stored number. The balance is the sum of the entries that count."""
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q, Sum
from django.utils import timezone


class PointsTransaction(models.Model):
    class Type(models.TextChoices):
        REFERRAL_EARN = "referral_earn", "За приглашённого"
        MANUAL_CREDIT = "manual_credit", "Начисление вручную"
        REDEEM = "redeem", "Списание в брони"
        REVERSAL = "reversal", "Возврат списания"
        REFUND_CLAWBACK = "refund_clawback", "Сторно при возврате"
        EXPIRY = "expiry", "Сгорание"
        ADMIN_ADJUST = "admin_adjust", "Корректировка"

    class Status(models.TextChoices):
        PENDING = "pending", "Ожидает"
        ACTIVE = "active", "Доступны"
        USED = "used", "Использованы"
        CANCELLED = "cancelled", "Отменены"
        EXPIRED = "expired", "Сгорели"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="points")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    type = models.CharField(max_length=20, choices=Type.choices)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    source_booking = models.ForeignKey("bookings.Booking", on_delete=models.PROTECT, null=True, blank=True, related_name="points")
    source_referral = models.ForeignKey("accounts.Referral", on_delete=models.PROTECT, null=True, blank=True)
    earned_at = models.DateTimeField(default=timezone.now)
    activates_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    description = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "проводка Points"
        verbose_name_plural = "Points: журнал"
        ordering = ["-earned_at"]
        constraints = [
            models.UniqueConstraint(fields=["type", "source_booking", "user"], condition=Q(source_booking__isnull=False), name="points_once_per_booking"),
        ]

    def save(self, *args, **kwargs):
        if self.pk and type(self).objects.filter(pk=self.pk, amount=self.amount).count() == 0:
            raise ValueError("Сумма проводки не меняется: создайте корректировку.")
        super().save(*args, **kwargs)


def counted(qs, now=None):
    """Entries that count towards the available balance right now."""
    now = now or timezone.now()
    return qs.exclude(status__in=[PointsTransaction.Status.CANCELLED]).filter(
        Q(amount__lt=0) | Q(activates_at__isnull=True) | Q(activates_at__lte=now)
    )


def balance(user, now=None) -> Decimal:
    total = counted(PointsTransaction.objects.filter(user=user), now).aggregate(s=Sum("amount"))["s"]
    return total or Decimal("0")


def pending(user, now=None) -> Decimal:
    now = now or timezone.now()
    total = (
        PointsTransaction.objects.filter(user=user, amount__gt=0, activates_at__gt=now)
        .exclude(status=PointsTransaction.Status.CANCELLED)
        .aggregate(s=Sum("amount"))["s"]
    )
    return total or Decimal("0")
