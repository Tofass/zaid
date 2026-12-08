from django.conf import settings
from django.core.mail import mail_admins
from rest_framework import serializers, status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from bookings.models import Booking

from .models import Ticket


class TicketIn(serializers.Serializer):
    topic = serializers.CharField(max_length=40)
    message = serializers.CharField(max_length=4000)
    booking = serializers.CharField(max_length=20, required=False, allow_blank=True)


def ticket_payload(t: Ticket) -> dict:
    return {"id": t.pk, "topic": t.topic, "message": t.message, "reply": t.reply, "status": t.status, "createdAt": t.created_at.isoformat(), "booking": t.booking and t.booking.number}


@api_view(["GET", "POST"])
def tickets(request):
    """Any signed-in partner, approved or not, can write to support."""
    if request.method == "GET":
        return Response([ticket_payload(t) for t in Ticket.objects.filter(user=request.user).select_related("booking")[:50]])
    s = TicketIn(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    booking = None
    if d.get("booking"):
        booking = Booking.objects.filter(partner=request.user, number=d["booking"].strip().upper()).first()
    t = Ticket.objects.create(user=request.user, topic=d["topic"], message=d["message"].strip(), booking=booking)
    mail_admins(f"Обращение #{t.pk}: {t.topic}", f"{request.user}\n\n{t.message}\n\n{settings.API_URL}/admin/support/ticket/{t.pk}/change/", fail_silently=True)
    return Response(ticket_payload(t), status=status.HTTP_201_CREATED)
