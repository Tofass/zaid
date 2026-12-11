from urllib.parse import quote

from django.contrib import admin, messages
from django.utils.html import format_html

from . import services
from .models import Booking, BookingEvent, OrganizerConfirmation

S, P = Booking.Status, Booking.Payment
TONE = {S.PENDING: "#b26a00", S.CONFIRMED: "#1a7f37", S.MODIFIED: "#b26a00", S.COMPLETED: "#1a7f37"}


class EventInline(admin.TabularInline):
    model = BookingEvent
    extra = 0
    can_delete = False
    fields = readonly_fields = ("at", "field", "old", "new", "who", "reason")

    @admin.display(description="кто")
    def who(self, obj):
        return obj.actor or obj.actor_label or "—"

    def has_add_permission(self, request, obj=None):
        return False


class ConfirmationInline(admin.TabularInline):
    model = OrganizerConfirmation
    extra = 0
    can_delete = False
    fields = readonly_fields = ("created_at", "created_by", "expires_at", "responded_at", "response", "reason")

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    """The booking queue. Statuses change only through the actions, so every change passes the rules and is logged."""

    list_display = ("public_number", "tour_date", "status_tag", "payment_status", "tour", "guests", "lead_name", "hotel_name", "partner", "amount_due")
    list_filter = ("status", "payment_status", "payment_method", "offer__organizer", "offer__tour__resort")
    date_hierarchy = "tour_date"
    search_fields = ("public_number", "lead_name", "phone", "hotel_name", "partner__email", "partner__last_name")
    ordering = ("tour_date", "created_at")
    list_select_related = ("offer__tour", "partner")
    inlines = [ConfirmationInline, EventInline]
    actions = ["send_to_organizer", "confirm", "cancel_by_organizer", "complete", "no_show", "mark_paid", "mark_refunded"]
    fieldsets = (
        (None, {"fields": ("public_number", "status", "payment_status", "payment_method", "created_at")}),
        ("Тур", {"fields": ("offer", "organizer_contacts", "tour_date", "pickup_time")}),
        ("Турист", {"fields": ("lead_name", "phone", "whatsapp", ("adults", "children", "infants"), "hotel", "hotel_name", "room", "tourist_language", "requests")}),
        ("Партнёр", {"fields": ("partner",)}),
        ("Деньги (зафиксированы при создании)", {"fields": (("price_adult", "price_child", "price_infant"), "partner_total", "points_used", "amount_due", "net_total", "margin", "cancellation_snapshot")}),
    )

    def get_readonly_fields(self, request, obj=None):
        # Everything is a record of what the partner booked; the manager only sets the exact pickup time.
        return [f.name for f in self.model._meta.fields if f.name != "pickup_time"] + ["organizer_contacts", "margin"]

    def get_fieldsets(self, request, obj=None):
        fs = super().get_fieldsets(request, obj)
        if request.user.has_perm("catalog.view_netprice"):
            return fs
        hide = {"net_total", "margin"}
        return [(t, {**o, "fields": tuple(f for f in o["fields"] if f not in hide)}) for t, o in fs]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(description="тур", ordering="offer__tour__title_ru")
    def tour(self, obj):
        return obj.offer.tour.title_ru

    @admin.display(description="гости")
    def guests(self, obj):
        return f"{obj.adults} + {obj.children} + {obj.infants}"

    @admin.display(description="статус", ordering="status")
    def status_tag(self, obj):
        return format_html('<b style="color:{}">{}</b>', TONE.get(obj.status, "#b00020"), obj.get_status_display())

    @admin.display(description="маржа")
    def margin(self, obj):
        return obj.partner_total - obj.net_total

    @admin.display(description="организатор")
    def organizer_contacts(self, obj):
        o = obj.offer.organizer
        return " · ".join(x for x in (o.trade_name, o.contact_person, o.phone, f"WhatsApp {o.whatsapp}" if o.whatsapp else "") if x)

    def _each(self, request, queryset, fn, done):
        ok = 0
        for b in queryset:
            try:
                fn(b)
                ok += 1
            except services.BookingError as e:
                self.message_user(request, f"{b.public_number}: {e.message}", messages.WARNING)
        if ok:
            self.message_user(request, f"{done}: {ok}", messages.SUCCESS)

    @admin.action(description="1. Создать ссылку организатору (подтвердить / отклонить)", permissions=["change"])
    def send_to_organizer(self, request, queryset):
        for b in queryset.select_related("offer__organizer", "offer__tour"):
            try:
                link = services.create_organizer_link(b, request.user, request)
            except services.BookingError as e:
                self.message_user(request, f"{b.public_number}: {e.message}", messages.WARNING)
                continue
            o = b.offer.organizer
            text = f"{b.public_number}: {b.offer.tour.title_tr or b.offer.tour.title_ru}, {b.tour_date:%d.%m.%Y}, {b.adults}+{b.children}+{b.infants}, {b.hotel_name}\n{link}"
            wa = "".join(ch for ch in o.whatsapp if ch.isdigit())
            send = format_html(' <a href="https://wa.me/{}?text={}" target="_blank" rel="noopener">Отправить в WhatsApp: {}</a>', wa, quote(text), o.trade_name) if wa else f" У организатора «{o.trade_name}» не указан WhatsApp: скопируйте ссылку вручную."
            self.message_user(request, format_html('{}: <a href="{}">{}</a>.{}', b.public_number, link, link, send), messages.SUCCESS)

    @admin.action(description="2. Подтвердить (организатор ответил по телефону)", permissions=["change"])
    def confirm(self, request, queryset):
        self._each(request, queryset, lambda b: services.set_status(b, S.CONFIRMED, actor=request.user), "Подтверждено")

    @admin.action(description="Отменить: организатор не берёт", permissions=["change"])
    def cancel_by_organizer(self, request, queryset):
        self._each(request, queryset, lambda b: services.set_status(b, S.CANCELLED_BY_ORGANIZER, actor=request.user, reason="отменено менеджером"), "Отменено")

    @admin.action(description="3. Тур проведён (начислить Points пригласителю)", permissions=["change"])
    def complete(self, request, queryset):
        self._each(request, queryset, lambda b: services.set_status(b, S.COMPLETED, actor=request.user), "Завершено")

    @admin.action(description="Турист не пришёл", permissions=["change"])
    def no_show(self, request, queryset):
        self._each(request, queryset, lambda b: services.set_status(b, S.NO_SHOW, actor=request.user), "Отмечено")

    @admin.action(description="Оплата получена", permissions=["change"])
    def mark_paid(self, request, queryset):
        self._each(request, queryset, lambda b: services.set_payment(b, P.PAID, actor=request.user), "Оплачено")

    @admin.action(description="Оплата возвращена", permissions=["change"])
    def mark_refunded(self, request, queryset):
        self._each(request, queryset, lambda b: services.set_payment(b, P.REFUNDED, actor=request.user), "Возвращено")
