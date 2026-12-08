from django.contrib import admin

from .models import Category, District, Hotel, NetPrice, Organizer, PickupZone, PricingRule, Region, Resort, Setting, Tour, TourOffer, tx


class L10nTitle:
    @admin.display(description="название")
    def ru(self, obj):
        return tx(getattr(obj, "title", None) or obj.name, "ru")


@admin.register(Region)
class RegionAdmin(L10nTitle, admin.ModelAdmin):
    list_display = ("slug", "ru")


@admin.register(Resort)
class ResortAdmin(L10nTitle, admin.ModelAdmin):
    list_display = ("slug", "ru", "region", "sort")


@admin.register(District)
class DistrictAdmin(L10nTitle, admin.ModelAdmin):
    list_display = ("id", "ru", "resort")
    list_filter = ("resort",)


@admin.register(PickupZone)
class PickupZoneAdmin(L10nTitle, admin.ModelAdmin):
    list_display = ("code", "ru", "resort")
    list_filter = ("resort",)


@admin.register(Hotel)
class HotelAdmin(admin.ModelAdmin):
    list_display = ("name", "kind", "resort", "district", "pickup_zone")
    list_filter = ("resort", "kind", "pickup_zone", "district")
    list_editable = ("pickup_zone",)
    search_fields = ("name", "id")
    readonly_fields = ("id", "name", "kind", "lat", "lon", "resort", "district")


@admin.register(Category)
class CategoryAdmin(L10nTitle, admin.ModelAdmin):
    list_display = ("slug", "ru", "parent", "sort")


@admin.register(Organizer)
class OrganizerAdmin(admin.ModelAdmin):
    list_display = ("trade_name", "contact_person", "phone", "whatsapp", "status", "is_sample")
    list_filter = ("status", "is_sample")
    search_fields = ("trade_name", "legal_name", "contact_person", "phone")


class NetPriceInline(admin.TabularInline):
    model = NetPrice
    extra = 1
    fields = ("valid_from", "valid_to", "currency", "adult", "child", "infant", "created_by", "created_at")
    readonly_fields = ("created_by", "created_at")
    can_delete = False

    def has_change_permission(self, request, obj=None):
        return False  # append-only: add a new row instead


class OfferInline(admin.StackedInline):
    model = TourOffer
    extra = 0
    show_change_link = True
    fields = ("id", "organizer", "display_brand", "status", "days_of_week", ("pickup_from", "pickup_to"), "duration_hours", "guide_languages", "cancellation")


@admin.register(Tour)
class TourAdmin(L10nTitle, admin.ModelAdmin):
    list_display = ("slug", "ru", "resort", "category", "status", "is_sample", "offers_n")
    list_filter = ("status", "resort", "category", "is_sample")
    search_fields = ("slug", "title__ru", "title__tr")
    inlines = [OfferInline]

    @admin.display(description="офферов")
    def offers_n(self, t):
        return t.offers.count()


@admin.register(TourOffer)
class TourOfferAdmin(admin.ModelAdmin):
    list_display = ("id", "tour", "display_brand", "organizer", "status", "price_now")
    list_filter = ("status", "organizer", "tour__resort")
    search_fields = ("id", "display_brand", "tour__slug")
    inlines = [NetPriceInline]

    @admin.display(description="net сейчас (взр/реб/мл)")
    def price_now(self, o):
        n = o.current_net()
        return f"{n.adult} / {n.child} / {n.infant} {n.currency}" if n else "— нет цены, не продаётся"

    def save_formset(self, request, form, formset, change):
        for obj in formset.save(commit=False):
            if isinstance(obj, NetPrice) and not obj.pk:
                obj.created_by = request.user
            obj.save()
        formset.save_m2m()


@admin.register(PricingRule)
class PricingRuleAdmin(admin.ModelAdmin):
    list_display = ("__str__", "scope", "markup_pct", "priority", "active", "valid_from", "valid_to")
    list_filter = ("scope", "active")
    autocomplete_fields = ("offer", "partner")


@admin.register(Setting)
class SettingAdmin(admin.ModelAdmin):
    list_display = ("key", "value", "note")
    list_editable = ("value",)
