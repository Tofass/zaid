"""Every change to Points goes through here, inside a transaction, as a new ledger row."""
from datetime import timedelta
from decimal import ROUND_DOWN, Decimal

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from catalog.models import PlatformSettings

from .models import PointsTransaction as Tx

COUNTED = (Tx.Status.ACTIVE, Tx.Status.USED)


def activate_due(user=None) -> int:
    """Pending earnings whose hold is over become spendable. Called on read and by the activate_points command."""
    qs = Tx.objects.filter(status=Tx.Status.PENDING, activates_at__lte=timezone.now())
    if user is not None:
        qs = qs.filter(user=user)
    return qs.update(status=Tx.Status.ACTIVE)


def summary(user) -> dict:
    activate_due(user)
    qs = Tx.objects.filter(user=user)
    total = lambda q: qs.filter(q).aggregate(s=Sum("amount"))["s"] or 0  # noqa: E731
    return {
        "available": total(Q(status__in=COUNTED)),
        "pending": total(Q(status=Tx.Status.PENDING, amount__gt=0)),
        "used": -total(Q(type=Tx.Type.REDEEM)) - total(Q(type=Tx.Type.REVERSAL)),
        "cancelled": total(Q(status__in=(Tx.Status.CANCELLED, Tx.Status.EXPIRED), amount__gt=0)),
    }


def redeem_cap(margin: Decimal) -> int:
    """How many Points one booking may absorb: a share of the platform's margin, so Points never eat the net price."""
    pct = PlatformSettings.load().points_redeem_cap_pct
    return int((margin * pct / Decimal(100)).to_integral_value(rounding=ROUND_DOWN))


def redeemable(user, margin: Decimal) -> int:
    return max(0, min(summary(user)["available"], redeem_cap(margin)))


def redeem(booking, amount: int):
    """Caller holds the transaction and a row lock on the user (see bookings.services.create_booking)."""
    if amount > 0:
        Tx.objects.create(user=booking.partner, amount=-amount, type=Tx.Type.REDEEM, status=Tx.Status.USED, source_booking=booking, description=booking.public_number)


@transaction.atomic
def on_booking_cancelled(booking, actor=None):
    """Give back what the partner spent, and undo what the inviter earned."""
    if booking.points_used and not Tx.objects.filter(type=Tx.Type.REVERSAL, source_booking=booking, user=booking.partner).exists():
        Tx.objects.create(user=booking.partner, amount=booking.points_used, type=Tx.Type.REVERSAL, status=Tx.Status.ACTIVE, source_booking=booking, description=booking.public_number, created_by=actor)
    for earn in Tx.objects.select_for_update().filter(type=Tx.Type.REFERRAL_EARN, source_booking=booking):
        if earn.status == Tx.Status.PENDING:
            earn.status = Tx.Status.CANCELLED
            earn.save(update_fields=["status"])
        elif earn.status == Tx.Status.ACTIVE and not Tx.objects.filter(type=Tx.Type.REFUND_CLAWBACK, source_booking=booking, user=earn.user).exists():
            Tx.objects.create(user=earn.user, amount=-earn.amount, type=Tx.Type.REFUND_CLAWBACK, status=Tx.Status.ACTIVE, source_booking=booking, description=booking.public_number, created_by=actor)


@transaction.atomic
def on_booking_completed(booking):
    """The inviter of the booking's partner earns a share of the margin, held for a few days in case of disputes."""
    referral = getattr(booking.partner, "invited_by", None)
    if referral is None:
        return None
    cfg = PlatformSettings.load()
    margin = max(booking.partner_total - booking.net_total, Decimal(0))
    amount = int((margin * cfg.points_earn_pct / Decimal(100)).to_integral_value(rounding=ROUND_DOWN))
    if amount <= 0:
        return None
    tx, _ = Tx.objects.get_or_create(
        type=Tx.Type.REFERRAL_EARN, source_booking=booking, user=referral.referrer,
        defaults={"amount": amount, "status": Tx.Status.PENDING, "activates_at": timezone.now() + timedelta(days=cfg.points_hold_days), "description": booking.public_number},
    )
    return tx
