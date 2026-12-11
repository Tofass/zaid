from django.contrib import admin
from django.utils import timezone

from .models import Ticket


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ("created_at", "user", "subject", "booking_number", "status")
    list_filter = ("status",)
    search_fields = ("subject", "message", "booking_number", "user__email")
    readonly_fields = ("user", "subject", "booking_number", "message", "created_at", "answered_at")
    fields = ("user", "created_at", "subject", "booking_number", "message", "answer", "status", "answered_at")

    def has_add_permission(self, request):
        return False

    def save_model(self, request, obj, form, change):
        if "answer" in form.changed_data and obj.answer.strip():
            obj.answered_at = timezone.now()
            if obj.status == Ticket.Status.OPEN:
                obj.status = Ticket.Status.ANSWERED
        super().save_model(request, obj, form, change)
