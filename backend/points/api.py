from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.models import Referral, User
from bookings.models import Booking
from catalog.api import num
from catalog.models import PlatformSettings
from config.api import IsApprovedPartner

from . import services
from .models import PointsTransaction as Tx


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def points(request):
    cfg = PlatformSettings.load()
    summary = services.summary(request.user)
    ledger = [
        {"id": str(t.id), "date": timezone.localdate(t.created_at).isoformat(), "type": t.type, "amount": t.amount, "status": t.status, "source": t.description}
        for t in Tx.objects.filter(user=request.user)[:200]
    ]
    return Response({
        "summary": summary, "ledger": ledger,
        "rules": {"earnPct": num(cfg.points_earn_pct), "redeemCapPct": num(cfg.points_redeem_cap_pct), "holdDays": cfg.points_hold_days},
    })


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def referrals(request):
    rows = []
    invited = Referral.objects.filter(referrer=request.user).select_related("referred").order_by("-created_at")
    for r in invited:
        u = r.referred
        completed = Booking.objects.filter(partner=u, status=Booking.Status.COMPLETED).aggregate(n=Count("id"))["n"]
        earned = Tx.objects.filter(user=request.user, type=Tx.Type.REFERRAL_EARN, source_booking__partner=u).exclude(status=Tx.Status.CANCELLED).aggregate(s=Sum("amount"))["s"] or 0
        status = "active" if u.status == User.Status.ACTIVE else "pending" if u.status in (User.Status.PENDING, User.Status.INFO_REQUESTED) else "restricted"
        # First name and an initial: enough to recognise a colleague, not enough to leak a full name.
        name = f"{u.first_name} {u.last_name[:1]}.".strip() if u.last_name else u.first_name
        rows.append({"name": name, "registeredAt": timezone.localdate(r.created_at).isoformat(), "status": status, "completed": completed, "points": earned})
    return Response({"code": request.user.partner.referral_code, "invited": rows})
