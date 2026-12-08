from django.db.models import Count, Q, Sum
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.auth import IsApprovedPartner
from accounts.models import Referral, User
from bookings.models import BookingStatus

from .models import PointsTransaction, balance, pending


def tx_payload(t: PointsTransaction) -> dict:
    return {
        "id": t.pk,
        "date": t.earned_at.date().isoformat(),
        "type": t.type,
        "amount": float(t.amount),
        "status": t.status,
        "activatesAt": t.activates_at and t.activates_at.date().isoformat(),
        "source": t.description,
    }


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def points(request):
    u = request.user
    ledger = PointsTransaction.objects.filter(user=u)
    earned = ledger.filter(amount__gt=0).exclude(status=PointsTransaction.Status.CANCELLED).exclude(type=PointsTransaction.Type.REVERSAL).aggregate(s=Sum("amount"))["s"] or 0
    used = -(ledger.filter(type=PointsTransaction.Type.REDEEM).aggregate(s=Sum("amount"))["s"] or 0) - (ledger.filter(type=PointsTransaction.Type.REVERSAL).aggregate(s=Sum("amount"))["s"] or 0)
    return Response({
        "summary": {"available": float(balance(u)), "pending": float(pending(u)), "earned": float(earned), "used": float(used)},
        "ledger": [tx_payload(t) for t in ledger[:200]],
    })


@api_view(["GET"])
@permission_classes([IsApprovedPartner])
def referrals(request):
    rows = (
        Referral.objects.filter(referrer=request.user)
        .select_related("referred")
        .annotate(done=Count("referred__bookings", filter=Q(referred__bookings__status=BookingStatus.COMPLETED)))
        .order_by("-registered_at")
    )
    out = []
    for r in rows:
        earned = PointsTransaction.objects.filter(user=request.user, source_referral=r).exclude(status=PointsTransaction.Status.CANCELLED).aggregate(s=Sum("amount"))["s"] or 0
        u: User = r.referred
        st = "active" if u.status == User.Status.ACTIVE else "pending" if u.status in (User.Status.PENDING, User.Status.INFO_REQUESTED) else "restricted"
        # Only the first name and initial: partners must not harvest each other's contacts through referrals.
        out.append({"name": f"{u.first_name} {u.last_name[:1]}.", "registeredAt": r.registered_at.date().isoformat(), "status": st, "completed": r.done, "points": float(earned)})
    return Response({"code": request.user.partner.referral_code, "referrals": out})
