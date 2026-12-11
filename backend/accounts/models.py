import secrets
import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I: codes are read aloud and typed by hand


def normalize_phone(raw: str) -> str:
    """Keep a leading + and digits only, so "+90 (500) 000-00-00" and "+905000000000" are one phone."""
    raw = (raw or "").strip()
    digits = "".join(ch for ch in raw if ch.isdigit())
    return ("+" if raw.startswith("+") or raw.startswith("00") else "") + (digits[2:] if raw.startswith("00") else digits)


def new_referral_code() -> str:
    return "".join(secrets.choice(REFERRAL_ALPHABET) for _ in range(8))


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("email is required")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("status", User.Status.ACTIVE)
        return self.create_user(email, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    """One person, one user. Partner data hangs off PartnerProfile; staff are users with is_staff and groups."""

    class Status(models.TextChoices):
        PENDING = "pending", "Ожидает одобрения"
        ACTIVE = "active", "Активен"
        INFO_REQUESTED = "info_requested", "Запрошены данные"
        RESTRICTED = "restricted", "Ограничен"
        BLOCKED = "blocked", "Заблокирован"
        REJECTED = "rejected", "Отклонён"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField("e-mail", unique=True)
    phone = models.CharField("телефон", max_length=20, unique=True, null=True, blank=True)
    first_name = models.CharField("имя", max_length=80, blank=True)
    last_name = models.CharField("фамилия", max_length=80, blank=True)
    preferred_language = models.CharField("язык общения", max_length=2, default="ru")
    country = models.CharField("страна проживания", max_length=80, blank=True)
    status = models.CharField("статус", max_length=16, choices=Status.choices, default=Status.PENDING)
    is_staff = models.BooleanField("сотрудник", default=False, help_text="Может входить в админку.")
    is_active = models.BooleanField("может входить", default=True)
    created_at = models.DateTimeField("зарегистрирован", default=timezone.now)

    objects = UserManager()
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        verbose_name = "пользователь"
        verbose_name_plural = "пользователи"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.full_name or self.email}"

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_approved_partner(self) -> bool:
        return self.is_active and self.status == self.Status.ACTIVE and hasattr(self, "partner")

    def save(self, *args, **kwargs):
        self.email = (self.email or "").strip().lower()
        self.phone = normalize_phone(self.phone) or None
        super().save(*args, **kwargs)


class PartnerProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True, related_name="partner", verbose_name="пользователь")
    work_resort = models.ForeignKey("catalog.Resort", null=True, blank=True, on_delete=models.SET_NULL, verbose_name="регион работы")
    company_name = models.CharField("компания", max_length=160, blank=True)
    profession = models.CharField("профессия", max_length=80, blank=True)
    referral_code = models.CharField("реферальный код", max_length=16, unique=True, default=new_referral_code)
    notify_channels = models.JSONField("каналы уведомлений", default=list, blank=True)
    rules_accepted_at = models.DateTimeField("правила приняты", null=True, blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", verbose_name="кто одобрил")
    approved_at = models.DateTimeField("одобрен", null=True, blank=True)
    notes_internal = models.TextField("внутренние заметки", blank=True, help_text="Партнёр этого не видит.")

    class Meta:
        verbose_name = "профиль партнёра"
        verbose_name_plural = "профили партнёров"

    def __str__(self):
        return str(self.user)


class Referral(models.Model):
    """Who invited whom. One inviter per person, fixed at registration."""

    referrer = models.ForeignKey(User, on_delete=models.PROTECT, related_name="invited", verbose_name="пригласил")
    referred = models.OneToOneField(User, on_delete=models.CASCADE, related_name="invited_by", verbose_name="приглашённый")
    created_at = models.DateTimeField("когда", default=timezone.now)
    change_reason = models.CharField("причина смены пригласителя", max_length=255, blank=True)

    class Meta:
        verbose_name = "реферал"
        verbose_name_plural = "рефералы"
        constraints = [models.CheckConstraint(condition=~models.Q(referrer=models.F("referred")), name="referral_not_self")]

    def __str__(self):
        return f"{self.referrer} → {self.referred}"


def document_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"documents/{instance.user_id}/{uuid.uuid4().hex}.{ext}"


class UserDocument(models.Model):
    class Status(models.TextChoices):
        NEW = "new", "Новый"
        ACCEPTED = "accepted", "Принят"
        REJECTED = "rejected", "Отклонён"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="documents", verbose_name="пользователь")
    file = models.FileField("файл", upload_to=document_path)
    original_name = models.CharField("имя файла", max_length=200)
    status = models.CharField("статус", max_length=10, choices=Status.choices, default=Status.NEW)
    uploaded_at = models.DateTimeField("загружен", default=timezone.now)

    class Meta:
        verbose_name = "документ"
        verbose_name_plural = "документы"
        ordering = ["-uploaded_at"]

    def __str__(self):
        return self.original_name


class LoginEvent(models.Model):
    user = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE, related_name="logins", verbose_name="пользователь")
    login = models.CharField("введённый логин", max_length=254)
    ip = models.GenericIPAddressField("IP", null=True, blank=True)
    user_agent = models.CharField("браузер", max_length=255, blank=True)
    success = models.BooleanField("успешно")
    at = models.DateTimeField("когда", default=timezone.now)

    class Meta:
        verbose_name = "вход"
        verbose_name_plural = "журнал входов"
        ordering = ["-at"]
