from django import forms
from django.contrib import admin
from django.utils.html import format_html

from .models import LANGS, Category, District, Hotel, NetPrice, Offer, Organizer, PlatformSettings, PricingRule, Resort, Tour
from .pricing import PriceBook

DAY_CHOICES = [(1, "Пн"), (2, "Вт"), (3, "Ср"), (4, "Чт"), (5, "Пт"), (6, "Сб"), (0, "Вс")]


def i18n(name: str) -> tuple[str, ...]:
    return tuple(f"{name}_{lang}" for lang in LANGS)


def can_see_net(request) -> bool:
    """Content managers edit tours without seeing wholesale prices or margins."""
    return request.user.has_perm("catalog.view_netprice")


class TourForm(forms.ModelForm):
    days = forms.TypedMultipleChoiceField(label="Дни недели", choices=DAY_CHOICES, coerce=int, widget=forms.CheckboxSelectMultiple)

    class Meta:
        model = Tour
        fields = "__all__"


class OfferInline(admin.TabularInline):
    model = Offer
    extra = 0
    fields = ("display_brand", "organizer", "active", "prices")
    readonly_fields = ("prices",)
    show_change_link = True

    @admin.display(description="цены")
    def prices(self, obj):
        if not obj.pk:
            return "сохраните тур, затем откройте предложение и внесите оптовую цену"
        p = PriceBook().price(obj)
        return f"партнёру {p.adult:.0f} / {p.child:.0f} / {p.infant:.0f} €" if p else "цены ещё нет"


@admin.register(Tour)
class TourAdmin(admin.ModelAdmin):
    form = TourForm
    list_display = ("title_ru", "resort", "category", "status", "is_sample", "offers_count")
    list_filter = ("status", "is_sample", "resort", "category")
    list_editable = ("status",)
    search_fields = i18n("title") + ("slug",)
    prepopulated_fields = {"slug": ("title_en",)}
    inlines = [OfferInline]
    fieldsets = (
        (None, {"fields": ("slug", "resort", "category", "status", "is_sample", "sort")}),
        ("Расписание", {"fields": ("days", ("pickup_from", "pickup_to"), "duration_hours", "languages")}),
        ("Тексты на русском", {"fields": ("title_ru", "short_ru", "program_ru", "includes_ru", "excludes_ru", "bring_ru", "limits_ru")}),
        ("Türkçe", {"classes": ("collapse",), "description": "Пустое поле показывается по-русски.", "fields": ("title_tr", "short_tr", "program_tr", "includes_tr", "excludes_tr", "bring_tr", "limits_tr")}),
        ("English", {"classes": ("collapse",), "description": "Пустое поле показывается по-русски.", "fields": ("title_en", "short_en", "program_en", "includes_en", "excludes_en", "bring_en", "limits_en")}),
    )

    @admin.display(description="предложений")
    def offers_count(self, obj):
        return obj.offers.count()


class NetPriceInline(admin.TabularInline):
    """Prices are never edited: a new price is a new row with its own start date."""

    model = NetPrice
    extra = 1
    fields = ("valid_from", "adult", "child", "infant", "created_by", "created_at")
    readonly_fields = ("created_by", "created_at")
    can_delete = False
    verbose_name_plural = "оптовые цены (новая цена — новая строка)"

    def has_change_permission(self, request, obj=None):
        return False


class PricingRuleInline(admin.TabularInline):
    model = PricingRule
    extra = 0
    fields = ("partner", "markup_pct", "active", "note")
    autocomplete_fields = ("partner",)


@admin.register(Offer)
class OfferAdmin(admin.ModelAdmin):
    list_display = ("tour", "display_brand", "organizer", "active", "net_now", "partner_now", "margin_now")
    list_filter = ("active", "organizer", "tour__resort")
    search_fields = ("display_brand", "tour__title_ru", "organizer__trade_name")
    autocomplete_fields = ("tour", "organizer")
    fields = ("tour", "organizer", "display_brand", "active", "sort") + i18n("cancellation")

    def get_inlines(self, request, obj):
        return [NetPriceInline, PricingRuleInline] if can_see_net(request) else []

    def get_list_display(self, request):
        return self.list_display if can_see_net(request) else ("tour", "display_brand", "organizer", "active")

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("tour", "organizer").prefetch_related("net_prices")

    def _price(self, obj):
        if not hasattr(self, "_book"):
            self._book = PriceBook()
        return self._book.price(obj)

    def changelist_view(self, request, extra_context=None):
        self.__dict__.pop("_book", None)
        return super().changelist_view(request, extra_context)

    @admin.display(description="опт, взр./реб.")
    def net_now(self, obj):
        p = self._price(obj)
        return f"{p.net.adult:.0f} / {p.net.child:.0f} €" if p else format_html('<b style="color:#b00">нет цены</b>')

    @admin.display(description="партнёру")
    def partner_now(self, obj):
        p = self._price(obj)
        return f"{p.adult:.0f} / {p.child:.0f} €" if p else "—"

    @admin.display(description="маржа со взрослого")
    def margin_now(self, obj):
        p = self._price(obj)
        return f"{p.adult - p.net.adult:.0f} €" if p else "—"

    def save_formset(self, request, form, formset, change):
        for obj in formset.save(commit=False):
            if isinstance(obj, NetPrice) and not obj.pk:
                obj.created_by = request.user
            obj.save()
        for obj in formset.deleted_objects:
            obj.delete()
        formset.save_m2m()


@admin.register(Organizer)
class OrganizerAdmin(admin.ModelAdmin):
    list_display = ("trade_name", "contact_person", "phone", "whatsapp", "active")
    list_filter = ("active",)
    search_fields = ("trade_name", "legal_name", "contact_person", "phone")


@admin.register(PricingRule)
class PricingRuleAdmin(admin.ModelAdmin):
    list_display = ("markup_pct", "partner", "offer", "active", "note")
    list_filter = ("active",)
    autocomplete_fields = ("partner", "offer")


@admin.register(PlatformSettings)
class PlatformSettingsAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return not PlatformSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Resort)
class ResortAdmin(admin.ModelAdmin):
    list_display = ("name_ru", "slug", "sort")


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name_ru", "slug", "sort")


@admin.register(District)
class DistrictAdmin(admin.ModelAdmin):
    list_display = ("name_ru", "resort", "code", "sort")
    list_filter = ("resort",)
    search_fields = i18n("name")


@admin.register(Hotel)
class HotelAdmin(admin.ModelAdmin):
    """The list is editable in place, so pickup zones and times can be filled district by district."""

    list_display = ("name", "resort", "district", "pickup_zone", "pickup_time", "active")
    list_editable = ("pickup_zone", "pickup_time", "active")
    list_filter = ("resort", "district", "kind", "active")
    search_fields = ("name",)
    list_per_page = 50
    readonly_fields = ("id",)
