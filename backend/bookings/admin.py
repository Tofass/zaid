from urllib.parse import quote

from django import forms
from django.contrib import admin, messages
from django.utils.html import format_html

from catalog.models import tx

from .models import Booking, BookingStatusHistory, OrganizerConfirmation, PaymentStatus, Voucher
from .services import BookingError, allowed, move, organizer_link


class BookingForm(forms.ModelForm):
    """Status changes go through the state machine, with a reason, never by editing the field."""

    new_status = forms.ChoiceField(label="Новый статус брони", required=False)
    new_payment = forms.ChoiceField(label="Новый статус оплаты", required=False)
    reason = forms.CharField(label="Причина / комментарий", required=False, widget=forms.Textarea(attrs={"rows": 2}))

    class Meta:
        model = Booking
        fields = ("pickup_time", "room", "special_requests")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        b = self.instance
        labels = dict(Booking._meta.get_field("status").choices)
        plabels = dict(PaymentStatus.choices)
        self.fields["new_status"].choices = [("", "— не менять —")] + [(s, labels[s]) for s in sorted(allowed("status", b.status))]
        self.fields["new_payment"].choices = [("", "— не менять —")] + [(s, plabels[s]) for s in sorted(allowed("payment_status", b.payment_status))]

    def clean(self):
        d = super().clean()
        if (d.get("new_status") or d.get("new_payment")) and not d.get("reason", "").strip():
            self.add_error("reason", "Укажите причину смены статуса")
        return d


class HistoryInline(admin.TabularInline):
    model = BookingStatusHistory
    extra = 0
    can_delete = False
    readonly_fields = ("at", "field", "from_status", "to_status", "changed_by", "actor_label", "reason")

    def has_add_permission(self, request, obj=None):
        return False


class LinkInline(admin.TabularInline):
    model = OrganizerConfirmation
    extra = 0
    can_delete = False
    fields = ("created_at", "expires_at", "response", "responded_at", "pickup_time", "reason")
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


def _wa_text(b: Booking, url: str) -> str:
    return (
        f"EL-ZA Tours: yeni rezervasyon {b.number}\n{tx(b.offer.tour.title, 'tr')}\n"
        f"{b.tour_date:%d.%m.%Y}, {b.adults}+{b.children}+{b.infants}\n{b.hotel_name}\n"
        f"Onay / Подтвердить: {url}"
    )


@admin.action(description="Ссылка организатору (WhatsApp)")
def send_to_organizer(modeladmin, request, queryset):
    from django.conf import settings
    for b in queryset.select_related("offer__organizer", "offer__tour"):
        raw = organizer_link(b, request.user)
        url = f"{settings.API_URL}/o/{raw}"
        wa = b.offer.organizer.whatsapp
        wa_href = f"https://wa.me/{wa}?text={quote(_wa_text(b, url))}" if wa else f"https://wa.me/?text={quote(_wa_text(b, url))}"
        modeladmin.message_user(request, format_html('{}: <a href="{}" target="_blank" rel="noopener">отправить в WhatsApp</a> · <a href="{}" target="_blank" rel="noopener">открыть ссылку</a> <small>(одноразовая; показана один раз)</small>', b.number, wa_href, url), messages.SUCCESS)


def _bulk(modeladmin, request, queryset, field, to, label):
    ok = 0
    for b in queryset:
        try:
            move(b, field, to, by=request.user, actor_label="admin", reason=label)
            ok += 1
        except BookingError as e:
            modeladmin.message_user(request, f"{b.number}: {e.code}", messages.WARNING)
    modeladmin.message_user(request, f"Готово: {ok}", messages.SUCCESS)


@admin.action(description="Тур проведён (completed)")
def mark_completed(modeladmin, request, queryset):
    _bulk(modeladmin, request, queryset, "status", "completed", "массово: тур проведён")


@admin.action(description="Неявка (no_show)")
def mark_no_show(modeladmin, request, queryset):
    _bulk(modeladmin, request, queryset, "status", "no_show", "массово: неявка")


@admin.action(description="Оплата получена (paid)")
def mark_paid(modeladmin, request, queryset):
    _bulk(modeladmin, request, queryset, "payment_status", "paid", "массово: оплата получена")


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    form = BookingForm
    date_hierarchy = "tour_date"
    list_display = ("number", "tour_date", "tour", "partner", "guests", "hotel_name", "status", "payment_status", "amount_due", "created_at")
    list_filter = ("status", "payment_status", "payment_method", "offer__tour__resort", "offer__organizer")
    search_fields = ("number", "lead_name", "tourist_phone", "partner__email", "partner__last_name", "hotel_name")
    actions = [send_to_organizer, mark_completed, mark_no_show, mark_paid]
    inlines = [HistoryInline, LinkInline]
    readonly_fields = (
        "number", "partner", "offer", "organizer", "tour_date", "adults", "children", "infants", "lead_name", "tourist_phone", "tourist_whatsapp",
        "hotel", "hotel_name", "tourist_language", "status", "payment_status", "payment_method",
        "currency", "net_total", "partner_total", "points_used", "amount_due", "margin_view", "price_lines", "markup_pct", "cancellation_snapshot", "voucher_link", "created_at",
    )
    fieldsets = (
        ("Бронь", {"fields": ("number", "status", "payment_status", "payment_method", "partner", "offer", "organizer", "tour_date", "pickup_time")}),
        ("Туристы", {"fields": ("lead_name", "tourist_phone", "tourist_whatsapp", "tourist_language", ("adults", "children", "infants"), "hotel", "hotel_name", "room", "special_requests")}),
        ("Сменить статус", {"fields": ("new_status", "new_payment", "reason")}),
        ("Цена на момент брони", {"classes": ("collapse",), "fields": ("currency", "net_total", "partner_total", "points_used", "amount_due", "margin_view", "markup_pct", "price_lines", "cancellation_snapshot")}),
        ("Ваучер", {"fields": ("voucher_link", "created_at")}),
    )

    def has_add_permission(self, request):
        return False  # partners book through the site; staff book on a partner's behalf later

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(description="тур")
    def tour(self, b):
        return tx(b.offer.tour.title, "ru")

    @admin.display(description="гости")
    def guests(self, b):
        return f"{b.adults}+{b.children}+{b.infants}"

    @admin.display(description="организатор")
    def organizer(self, b):
        o = b.offer.organizer
        return f"{o.trade_name} · {o.contact_person} {o.phone}".strip()

    @admin.display(description="маржа")
    def margin_view(self, b):
        return f"{b.margin} {b.currency}"

    @admin.display(description="ваучер")
    def voucher_link(self, b):
        v = getattr(b, "voucher", None)
        if not v:
            return "появится после подтверждения"
        return format_html('<a href="{}" target="_blank" rel="noopener">{}</a>{}', v.verify_url, v.verify_url, " (аннулирован)" if v.revoked_at else "")

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        reason = form.cleaned_data.get("reason", "")
        try:
            if form.cleaned_data.get("new_status"):
                move(obj, "status", form.cleaned_data["new_status"], by=request.user, actor_label="admin", reason=reason)
            if form.cleaned_data.get("new_payment"):
                move(obj, "payment_status", form.cleaned_data["new_payment"], by=request.user, actor_label="admin", reason=reason)
        except BookingError as e:
            self.message_user(request, f"Статус не изменён: {e.code}", messages.ERROR)


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    list_display = ("booking", "issued_at", "revoked_at", "version")
    search_fields = ("booking__number",)
    readonly_fields = ("booking", "qr_token", "issued_at", "version")
