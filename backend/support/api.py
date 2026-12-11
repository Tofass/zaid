from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from config.api import IsApprovedPartner

from .models import Ticket
from config.i18n import L


class TicketIn(serializers.Serializer):
    subject = serializers.CharField(max_length=160)
    booking = serializers.CharField(max_length=20, required=False, allow_blank=True)
    message = serializers.CharField(max_length=5000)


def ticket_out(t: Ticket) -> dict:
    return {"id": t.id, "subject": t.subject, "booking": t.booking_number, "message": t.message, "answer": t.answer, "status": t.status, "createdAt": timezone.localdate(t.created_at).isoformat()}


@api_view(["GET", "POST"])
@permission_classes([IsApprovedPartner])
def tickets(request):
    if request.method == "POST":
        s = TicketIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if Ticket.objects.filter(user=request.user, status=Ticket.Status.OPEN).count() >= 20:
            return Response({"code": "too_many", "detail": L("Слишком много открытых обращений. Дождитесь ответа.", "Çok fazla açık talep var. Yanıtı bekleyin.", "Too many open requests. Wait for a reply.")}, status=400)
        t = Ticket.objects.create(user=request.user, subject=d["subject"].strip(), booking_number=d.get("booking", "").strip(), message=d["message"].strip())
        return Response(ticket_out(t), status=201)
    return Response([ticket_out(t) for t in Ticket.objects.filter(user=request.user)[:50]])
