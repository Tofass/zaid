"""Geography, hotels and the tour catalogue.

Translated text is stored as JSON {"ru": ..., "tr": ..., "en": ...}: a new language is a new key, not a migration.
Money is Decimal(12, 2) plus a currency code, never float.
"""
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

LANGS = ("ru", "tr", "en")


def l10n_default():
    return {k: "" for k in LANGS}


def validate_l10n(value):
    if not isinstance(value, dict) or not any(str(value.get(k, "")).strip() for k in LANGS):
        raise ValidationError('Нужен текст хотя бы на одном языке: {"ru": "...", "tr": "...", "en": "..."}')


def tx(value, lang: str) -> str:
    """Pick a language, falling back to ru, en, tr."""
    if not isinstance(value, dict):
        return str(value or "")
    for k in (lang, "ru", "en", "tr"):
        if value.get(k):
            return value[k]
    return ""


class Region(models.Model):
    slug = models.SlugField(primary_key=True)
    name = models.JSONField(default=l10n_default, validators=[validate_l10n])

    class Meta:
        verbose_name = "регион"
        verbose_name_plural = "регионы"

    def __str__(self):
        return tx(self.name, "ru")


class Resort(models.Model):
    slug = models.SlugField(primary_key=True)
    region = models.ForeignKey(Region, on_delete=models.PROTECT, related_name="resorts")
    name = models.JSONField(default=l10n_default, validators=[validate_l10n])
    known = models.JSONField("чем известен", default=l10n_default, blank=True)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "курорт"
        verbose_name_plural = "курорты"
        ordering = ["sort", "slug"]

    def __str__(self):
        return tx(self.name, "ru")


class District(models.Model):
    """A pickup district inside a resort (Konaklı, Mahmutlar, ...)."""

    id = models.SlugField(primary_key=True, max_length=60)
    resort = models.ForeignKey(Resort, on_delete=models.PROTECT, related_name="districts")
    name = models.JSONField(default=l10n_default, validators=[validate_l10n])
    lat = models.FloatField(null=True, blank=True)
    lon = models.FloatField(null=True, blank=True)
    osm_ref = models.CharField(max_length=40, blank=True)

    class Meta:
        verbose_name = "район"
        verbose_name_plural = "районы"
        ordering = ["resort", "id"]

    def __str__(self):
        return tx(self.name, "ru")


class PickupZone(models.Model):
    """Organiser-defined pickup zone with its time window. Kept apart from OSM hotel data (ODbL share-alike)."""

    code = models.SlugField(primary_key=True, max_length=60)
    resort = models.ForeignKey(Resort, on_delete=models.PROTECT, related_name="pickup_zones")
    name = models.JSONField(default=l10n_default, validators=[validate_l10n])

    class Meta:
        verbose_name = "зона сбора"
        verbose_name_plural = "зоны сбора"

    def __str__(self):
        return tx(self.name, "ru")


class Hotel(models.Model):
    """Hotel from OpenStreetMap. Names are kept exactly as in the source and never translated."""

    id = models.CharField(primary_key=True, max_length=40)  # OSM object, e.g. "way/123456"
    resort = models.ForeignKey(Resort, on_delete=models.PROTECT, related_name="hotels")
    district = models.ForeignKey(District, on_delete=models.PROTECT, related_name="hotels")
    name = models.CharField(max_length=200)
    kind = models.CharField(max_length=12, choices=[("hotel", "hotel"), ("apartment", "apartment")])
    lat = models.FloatField()
    lon = models.FloatField()
    pickup_zone = models.ForeignKey(PickupZone, on_delete=models.SET_NULL, null=True, blank=True, related_name="hotels")

    class Meta:
        verbose_name = "отель"
        verbose_name_plural = "отели"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Category(models.Model):
    slug = models.SlugField(primary_key=True)
    name = models.JSONField(default=l10n_default, validators=[validate_l10n])
    parent = models.ForeignKey("self", on_delete=models.PROTECT, null=True, blank=True)
    sort = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "категория"
        verbose_name_plural = "категории"
        ordering = ["sort", "slug"]

    def __str__(self):
        return tx(self.name, "ru")


class Organizer(models.Model):
    """Who actually runs the tour. Partners never receive any of these fields through the API."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Работаем"
        PAUSED = "paused", "Пауза"

    trade_name = models.CharField("торговое название", max_length=160)
    legal_name = models.CharField("юрлицо", max_length=200, blank=True)
    contact_person = models.CharField("контактное лицо", max_length=120, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    whatsapp = models.CharField("WhatsApp (только цифры, 90…)", max_length=20, blank=True)
    email = models.EmailField(blank=True)
    bank_info = models.TextField("банковские реквизиты", blank=True)
    notes_internal = models.TextField("заметки", blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)
    is_sample = models.BooleanField("пример (удалить перед запуском)", default=False)

    class Meta:
        verbose_name = "организатор"
        verbose_name_plural = "организаторы"
        ordering = ["trade_name"]

    def __str__(self):
        return self.trade_name


class Tour(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Черновик"
        PUBLISHED = "published", "Опубликован"
        ARCHIVED = "archived", "В архиве"

    slug = models.SlugField(primary_key=True, max_length=80)
    resort = models.ForeignKey(Resort, on_delete=models.PROTECT, related_name="tours")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="tours")
    title = models.JSONField(default=l10n_default, validators=[validate_l10n])
    short = models.JSONField("кратко", default=l10n_default, validators=[validate_l10n])
    program = models.JSONField("программа (список)", default=list, blank=True)
    includes = models.JSONField("включено (список)", default=list, blank=True)
    excludes = models.JSONField("не включено (список)", default=list, blank=True)
    bring = models.JSONField("взять с собой (список)", default=list, blank=True)
    limits = models.JSONField("ограничения", default=l10n_default, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_sample = models.BooleanField("пример (удалить перед запуском)", default=False)
    sort = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "тур"
        verbose_name_plural = "туры"
        ordering = ["sort", "slug"]

    def __str__(self):
        return tx(self.title, "ru")


class TourOffer(models.Model):
    """One organiser's offer for a tour: its days, pickup window, languages and price."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Продаётся"
        PAUSED = "paused", "Пауза"

    id = models.SlugField(primary_key=True, max_length=60)
    tour = models.ForeignKey(Tour, on_delete=models.PROTECT, related_name="offers")
    organizer = models.ForeignKey(Organizer, on_delete=models.PROTECT, related_name="offers")
    display_brand = models.CharField("название для партнёров", max_length=120)
    days_of_week = models.JSONField("дни (0 = вс … 6 = сб)", default=list)
    pickup_from = models.TimeField("сбор с")
    pickup_to = models.TimeField("сбор до")
    duration_hours = models.DecimalField(max_digits=4, decimal_places=1)
    guide_languages = models.JSONField("языки гида", default=list)
    cancellation = models.JSONField("условия отмены", default=l10n_default, validators=[validate_l10n])
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        verbose_name = "оффер"
        verbose_name_plural = "офферы"
        ordering = ["tour", "id"]

    def __str__(self):
        return f"{self.tour_id} / {self.display_brand}"

    def clean(self):
        if not isinstance(self.days_of_week, list) or any(d not in range(7) for d in self.days_of_week):
            raise ValidationError({"days_of_week": "Список чисел 0–6, например [1, 3, 5]"})

    @property
    def pickup_window(self) -> str:
        return f"{self.pickup_from:%H:%M}–{self.pickup_to:%H:%M}"

    def current_net(self, on=None):
        on = on or timezone.localdate()
        return (
            self.net_prices.filter(valid_from__lte=on)
            .filter(models.Q(valid_to__isnull=True) | models.Q(valid_to__gte=on))
            .order_by("-valid_from", "-created_at")
            .first()
        )


class NetPrice(models.Model):
    """What the organiser charges us. Append-only: a new price is a new row, so the history keeps itself."""

    offer = models.ForeignKey(TourOffer, on_delete=models.PROTECT, related_name="net_prices")
    valid_from = models.DateField(default=timezone.localdate)
    valid_to = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="EUR")
    adult = models.DecimalField(max_digits=12, decimal_places=2)
    child = models.DecimalField(max_digits=12, decimal_places=2)
    infant = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "net-цена"
        verbose_name_plural = "net-цены (история)"
        ordering = ["-valid_from", "-created_at"]

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError("Net-цены не редактируются: добавьте новую строку с новой датой.")
        super().save(*args, **kwargs)


class PricingRule(models.Model):
    """Markup on top of the net price. The most specific active rule wins: partner, then offer, then global."""

    class Scope(models.TextChoices):
        GLOBAL = "global", "Для всех"
        OFFER = "offer", "Для оффера"
        PARTNER = "partner", "Для партнёра"

    scope = models.CharField(max_length=10, choices=Scope.choices)
    offer = models.ForeignKey(TourOffer, on_delete=models.CASCADE, null=True, blank=True)
    partner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True)
    markup_pct = models.DecimalField("наценка, %", max_digits=6, decimal_places=2)
    priority = models.SmallIntegerField(default=0)
    active = models.BooleanField(default=True)
    valid_from = models.DateField(null=True, blank=True)
    valid_to = models.DateField(null=True, blank=True)

    class Meta:
        verbose_name = "правило наценки"
        verbose_name_plural = "правила наценки"

    def __str__(self):
        target = self.offer_id or (self.partner and self.partner.email) or "все"
        return f"{self.get_scope_display()}: {target} +{self.markup_pct}%"

    def clean(self):
        if self.scope == self.Scope.OFFER and not self.offer_id:
            raise ValidationError({"offer": "Укажите оффер"})
        if self.scope == self.Scope.PARTNER and not self.partner_id:
            raise ValidationError({"partner": "Укажите партнёра"})


class Setting(models.Model):
    """Business settings changed in the admin without a deploy (Points %, limits, lifetimes)."""

    DEFAULTS = {
        "referral_points_pct_of_margin": "10",
        "points_hold_days": "7",
        "points_lifetime_days": "365",
        "points_max_share_of_booking_pct": "50",
        "organizer_link_ttl_hours": "48",
    }

    key = models.CharField(primary_key=True, max_length=60)
    value = models.CharField(max_length=200)
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        verbose_name = "настройка"
        verbose_name_plural = "настройки"

    def __str__(self):
        return f"{self.key} = {self.value}"

    @classmethod
    def get(cls, key: str) -> str:
        row = cls.objects.filter(key=key).first()
        return row.value if row else cls.DEFAULTS[key]

    @classmethod
    def decimal(cls, key: str) -> Decimal:
        return Decimal(cls.get(key))

