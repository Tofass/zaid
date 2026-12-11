import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

LANGS = ("ru", "tr", "en")
LANG_LABELS = {"ru": "русский", "tr": "турецкий", "en": "английский"}


def add_i18n(cls, name: str, label: str, *, lines: bool = False, long: bool = False, max_length: int = 200):
    """Adds name_ru / name_tr / name_en columns. Only Russian is required; the API falls back to it."""
    for lang in LANGS:
        verbose = f"{label} ({LANG_LABELS[lang]})"
        if lines:
            field = models.TextField(verbose, blank=lang != "ru", help_text="Каждый пункт с новой строки.")
        elif long:
            field = models.TextField(verbose, blank=lang != "ru")
        else:
            field = models.CharField(verbose, max_length=max_length, blank=lang != "ru")
        cls.add_to_class(f"{name}_{lang}", field)


class I18nMixin:
    def l10n(self, name: str) -> dict:
        ru = getattr(self, f"{name}_ru")
        return {lang: getattr(self, f"{name}_{lang}") or ru for lang in LANGS}

    def l10n_lines(self, name: str) -> list[dict]:
        """Line lists zipped by position: item N in Russian pairs with item N in the other languages."""
        split = {lang: [x.strip() for x in getattr(self, f"{name}_{lang}").splitlines() if x.strip()] for lang in LANGS}
        return [{lang: (split[lang][i] if i < len(split[lang]) else ru) for lang in LANGS} for i, ru in enumerate(split["ru"])]


class Resort(I18nMixin, models.Model):
    slug = models.SlugField("код", primary_key=True, max_length=40)
    sort = models.PositiveSmallIntegerField("порядок", default=0)

    class Meta:
        verbose_name = "курорт"
        verbose_name_plural = "курорты"
        ordering = ["sort", "slug"]

    def __str__(self):
        return self.name_ru


add_i18n(Resort, "name", "название", max_length=80)


class Category(I18nMixin, models.Model):
    slug = models.SlugField("код", primary_key=True, max_length=40)
    sort = models.PositiveSmallIntegerField("порядок", default=0)

    class Meta:
        verbose_name = "категория"
        verbose_name_plural = "категории"
        ordering = ["sort", "slug"]

    def __str__(self):
        return self.name_ru


add_i18n(Category, "name", "название", max_length=80)


class District(I18nMixin, models.Model):
    """A pickup district inside a resort (for Alanya: Konaklı, Mahmutlar, ...)."""

    resort = models.ForeignKey(Resort, on_delete=models.CASCADE, related_name="districts", verbose_name="курорт")
    code = models.SlugField("код", max_length=40)
    lat = models.FloatField("широта", null=True, blank=True)
    lon = models.FloatField("долгота", null=True, blank=True)
    osm_ref = models.CharField("объект OSM", max_length=40, blank=True)
    sort = models.PositiveSmallIntegerField("порядок", default=0)

    class Meta:
        verbose_name = "район сбора"
        verbose_name_plural = "районы сбора"
        ordering = ["resort", "sort"]
        constraints = [models.UniqueConstraint(fields=["resort", "code"], name="district_code_per_resort")]

    def __str__(self):
        return f"{self.name_ru} ({self.resort_id})"


add_i18n(District, "name", "название", max_length=80)


def manual_hotel_id() -> str:
    return f"manual/{uuid.uuid4().hex[:12]}"


class Hotel(models.Model):
    """Hotels come from OpenStreetMap (ODbL); names stay exactly as in the source. Our own data is pickup_zone."""

    id = models.CharField("идентификатор", primary_key=True, max_length=40, default=manual_hotel_id, help_text="Объект OSM, например way/123456. У добавленных вручную создаётся сам.")
    resort = models.ForeignKey(Resort, on_delete=models.CASCADE, related_name="hotels", verbose_name="курорт")
    district = models.ForeignKey(District, null=True, blank=True, on_delete=models.SET_NULL, related_name="hotels", verbose_name="район")
    name = models.CharField("название", max_length=200)
    kind = models.CharField("тип", max_length=12, choices=[("hotel", "Отель"), ("apartment", "Апартаменты")], default="hotel")
    lat = models.FloatField("широта", null=True, blank=True)
    lon = models.FloatField("долгота", null=True, blank=True)
    pickup_zone = models.CharField("зона сбора", max_length=60, blank=True, help_text="Например «Алания запад». Пусто, пока организаторы не дали зоны.")
    pickup_time = models.CharField("время сбора", max_length=20, blank=True, help_text="Например 07:40–08:10. Показывается гиду при выборе отеля.")
    active = models.BooleanField("показывать", default=True)

    class Meta:
        verbose_name = "отель"
        verbose_name_plural = "отели"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Organizer(models.Model):
    """The company that runs the tour. Nothing from this table is ever sent to partners."""

    trade_name = models.CharField("название", max_length=160)
    legal_name = models.CharField("юридическое название", max_length=200, blank=True)
    contact_person = models.CharField("контактное лицо", max_length=120, blank=True)
    phone = models.CharField("телефон", max_length=30, blank=True)
    whatsapp = models.CharField("WhatsApp", max_length=30, blank=True, help_text="Только цифры с кодом страны: на этот номер уходит ссылка подтверждения брони.")
    telegram = models.CharField("Telegram", max_length=60, blank=True)
    email = models.EmailField("e-mail", blank=True)
    language = models.CharField("язык страницы подтверждения", max_length=2, choices=[(l, LANG_LABELS[l]) for l in LANGS], default="tr")
    notes_internal = models.TextField("внутренние заметки", blank=True)
    active = models.BooleanField("работаем", default=True)

    class Meta:
        verbose_name = "организатор"
        verbose_name_plural = "организаторы"
        ordering = ["trade_name"]

    def __str__(self):
        return self.trade_name


class Tour(I18nMixin, models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Черновик"
        PUBLISHED = "published", "Опубликован"

    slug = models.SlugField("адрес (латиницей)", unique=True, max_length=80)
    resort = models.ForeignKey(Resort, on_delete=models.PROTECT, related_name="tours", verbose_name="курорт")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="tours", verbose_name="категория")
    days = models.JSONField("дни недели", default=list, help_text="0 — воскресенье, 1 — понедельник … 6 — суббота.")
    pickup_from = models.TimeField("сбор от отелей, с")
    pickup_to = models.TimeField("сбор от отелей, до")
    duration_hours = models.PositiveSmallIntegerField("длительность, часов")
    languages = models.CharField("языки гида", max_length=60, help_text="Через запятую: RU, EN, DE")
    status = models.CharField("статус", max_length=10, choices=Status.choices, default=Status.DRAFT)
    is_sample = models.BooleanField("демо-данные", default=False, help_text="Пример для показа. Снимите галочку, когда впишете настоящие данные.")
    sort = models.PositiveSmallIntegerField("порядок", default=0)
    created_at = models.DateTimeField("создан", default=timezone.now)

    class Meta:
        verbose_name = "тур"
        verbose_name_plural = "туры"
        ordering = ["sort", "slug"]

    def __str__(self):
        return self.title_ru

    @property
    def pickup_window(self) -> str:
        return f"{self.pickup_from:%H:%M}–{self.pickup_to:%H:%M}"

    @property
    def language_list(self) -> list[str]:
        return [x.strip().upper() for x in self.languages.split(",") if x.strip()]


add_i18n(Tour, "title", "название")
add_i18n(Tour, "short", "коротко", max_length=300)
add_i18n(Tour, "program", "программа", lines=True)
add_i18n(Tour, "includes", "входит в цену", lines=True)
add_i18n(Tour, "excludes", "не входит", lines=True)
add_i18n(Tour, "bring", "взять с собой", lines=True)
add_i18n(Tour, "limits", "ограничения", max_length=300)


class Offer(I18nMixin, models.Model):
    """One organiser's offer for a tour. Partners see display_brand and the partner price, never the organiser."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tour = models.ForeignKey(Tour, on_delete=models.CASCADE, related_name="offers", verbose_name="тур")
    organizer = models.ForeignKey(Organizer, on_delete=models.PROTECT, related_name="offers", verbose_name="организатор")
    display_brand = models.CharField("название для партнёров", max_length=80, help_text="Что видит гид вместо имени организатора.")
    active = models.BooleanField("продаётся", default=True)
    sort = models.PositiveSmallIntegerField("порядок", default=0)

    class Meta:
        verbose_name = "предложение организатора"
        verbose_name_plural = "предложения организаторов"
        ordering = ["sort", "display_brand"]

    def __str__(self):
        return f"{self.tour}: {self.display_brand}"


add_i18n(Offer, "cancellation", "условия отмены", max_length=300)

money = dict(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0"))])


class NetPrice(models.Model):
    """The organiser's wholesale price. Append-only: a change is a new row, so the history is always there."""

    offer = models.ForeignKey(Offer, on_delete=models.CASCADE, related_name="net_prices", verbose_name="предложение")
    valid_from = models.DateField("действует с", default=timezone.localdate)
    currency = models.CharField("валюта", max_length=3, default="EUR", editable=False)
    adult = models.DecimalField("взрослый", **money)
    child = models.DecimalField("ребёнок", **money)
    infant = models.DecimalField("младенец", default=Decimal("0"), **money)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", verbose_name="кто внёс")
    created_at = models.DateTimeField("внесена", default=timezone.now)

    class Meta:
        verbose_name = "оптовая цена"
        verbose_name_plural = "оптовые цены"
        ordering = ["-valid_from", "-created_at"]

    def __str__(self):
        return f"{self.offer}: {self.adult}/{self.child}/{self.infant} с {self.valid_from:%d.%m.%Y}"


class PricingRule(models.Model):
    """A markup that overrides the platform default. The most specific active rule wins: partner, then offer."""

    offer = models.ForeignKey(Offer, null=True, blank=True, on_delete=models.CASCADE, related_name="pricing_rules", verbose_name="предложение", help_text="Пусто — для всех предложений.")
    partner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="pricing_rules", verbose_name="партнёр", help_text="Пусто — для всех партнёров.")
    markup_pct = models.DecimalField("наценка, %", max_digits=6, decimal_places=2, validators=[MinValueValidator(Decimal("0"))])
    active = models.BooleanField("действует", default=True)
    note = models.CharField("заметка", max_length=200, blank=True)

    class Meta:
        verbose_name = "правило наценки"
        verbose_name_plural = "правила наценки"

    def __str__(self):
        return f"{self.markup_pct}%: {self.partner or 'все партнёры'}, {self.offer or 'все предложения'}"


class PlatformSettings(models.Model):
    """One row with the numbers the business decides. Edited in the admin, no code change needed."""

    default_markup_pct = models.DecimalField("наценка по умолчанию, %", max_digits=6, decimal_places=2, default=Decimal("20"), help_text="Партнёрская цена = оптовая + этот процент, с округлением до целого евро.")
    points_earn_pct = models.DecimalField("Points пригласителю, % от маржи", max_digits=5, decimal_places=2, default=Decimal("10"), help_text="Маржа — разница между партнёрской и оптовой ценой брони. 1 Point = 1 евро скидки.")
    points_redeem_cap_pct = models.DecimalField("сколько маржи можно оплатить Points, %", max_digits=5, decimal_places=2, default=Decimal("50"))
    points_hold_days = models.PositiveSmallIntegerField("холд Points после тура, дней", default=7, help_text="Начисленные Points активируются через столько дней после завершения тура.")
    booking_prefix = models.CharField("префикс номера брони", max_length=6, default="ANT")
    organizer_link_hours = models.PositiveSmallIntegerField("срок жизни ссылки организатору, часов", default=48)

    class Meta:
        verbose_name = "настройки платформы"
        verbose_name_plural = "настройки платформы"

    def __str__(self):
        return "Настройки платформы"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls) -> "PlatformSettings":
        return cls.objects.get_or_create(pk=1)[0]
