from django.contrib import admin
from django.core.mail import send_mail
from django.utils import timezone

from .models import Ticket


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ("id", "created_at", "user", "topic", "booking", "status")
    list_filter = ("status", "topic")
    search_fields = ("user__email", "message", "booking__number")
    readonly_fields = ("user", "booking", "topic", "message", "created_at", "answered_at")
    fields = ("user", "booking", "topic", "message", "created_at", "reply", "status", "answered_at")

    def has_add_permission(self, request):
        return False

    def save_model(self, request, obj, form, change):
        if "reply" in form.changed_data and obj.reply.strip():
            obj.answered_at = timezone.now()
            if obj.status == Ticket.Status.OPEN:
                obj.status = Ticket.Status.ANSWERED
            send_mail(f"EL-ZA Tours: ответ на обращение #{obj.pk}", obj.reply, None, [obj.user.email], fail_silently=True)
        super().save_model(request, obj, form, change)
