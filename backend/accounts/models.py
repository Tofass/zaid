import hashlib
import secrets
import uuid
from datetime import timedelta

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class UserManager(BaseUserManager):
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
    """One person, one account. Partner, staff and later tourist are roles and profiles on it."""

    class Status(models.TextChoices):
        PENDING = "pending", "На проверке"
        ACTIVE = "active", "Активен"
        INFO_REQUESTED = "info_requested", "Запрошены данные"
        RESTRICTED = "restricted", "Ограничен"
        BLOCKED = "blocked", "Заблокирован"
        REJECTED = "rejected", "Отклонён"

    class Lang(models.TextChoices):
        RU = "ru", "Русский"
        TR = "tr", "Türkçe"
        EN = "en", "English"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField("e-mail", unique=True)
    phone = models.CharField("телефон", max_length=20, unique=True, null=True, blank=True)
    first_name = models.CharField("имя", max_length=80)
    last_name = models.CharField("фамилия", max_length=80)
    preferred_language = models.CharField("язык", max_length=2, choices=Lang.choices, default=Lang.RU)
    country = models.CharField("страна проживания", max_length=80, blank=True)
    status = models.CharField("статус", max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    status_note = models.TextField("сообщение партнёру о статусе", blank=True)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    accepted_rules_at = models.DateTimeField("принял правила и KVKK", null=True, blank=True)
    is_staff = models.BooleanField("сотрудник", default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    objects = UserManager()
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    class Meta:
        verbose_name = "пользователь"
        verbose_name_plural = "пользователи"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.first_name} {self.last_name} <{self.email}>"

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_approved_partner(self) -> bool:
        return self.status == self.Status.ACTIVE and hasattr(self, "partner")


def new_referral_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(8))


class PartnerProfile(models.Model):
    PROFESSIONS = ["guide", "rep", "agency", "hotel", "other"]

    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True, related_name="partner")
    work_resort = models.ForeignKey("catalog.Resort", on_delete=models.PROTECT, verbose_name="курорт работы")
    company_name = models.CharField("компания", max_length=160, blank=True)
    profession = models.CharField("род занятий", max_length=60)
    referral_code = models.CharField("реф-код", max_length=16, unique=True, default=new_referral_code)
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    approved_at = models.DateTimeField(null=True, blank=True)
    notes_internal = models.TextField("заметки (партнёр не видит)", blank=True)

    class Meta:
        verbose_name = "профиль партнёра"
        verbose_name_plural = "профили партнёров"

    def __str__(self):
        return str(self.user)


class Referral(models.Model):
    """Who invited whom. One inviter per person, for good; only a superuser changes it, with a reason."""

    referrer = models.ForeignKey(User, on_delete=models.PROTECT, related_name="referrals_made")
    referred = models.OneToOneField(User, on_delete=models.CASCADE, related_name="referred_by")
    registered_at = models.DateTimeField(default=timezone.now)
    change_reason = models.TextField(blank=True)

    class Meta:
        verbose_name = "реферал"
        verbose_name_plural = "рефералы"
        constraints = [models.CheckConstraint(condition=~models.Q(referrer=models.F("referred")), name="no_self_referral")]


class AuthToken(models.Model):
    """API session. Only a SHA-256 of the token is stored, so a database leak does not leak sessions."""

    TTL = timedelta(days=30)

    key_hash = models.CharField(max_length=64, unique=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tokens")
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    user_agent = models.CharField(max_length=255, blank=True)

    @staticmethod
    def hash(raw: str) -> str:
        return hashlib.sha256(raw.encode()).hexdigest()

    @classmethod
    def issue(cls, user, user_agent: str = "") -> str:
        raw = secrets.token_urlsafe(32)
        cls.objects.create(key_hash=cls.hash(raw), user=user, expires_at=timezone.now() + cls.TTL, user_agent=user_agent[:255])
        return raw


class OneTimeCode(models.Model):
    """E-mail verification and password reset links. Single use, short-lived, stored hashed."""

    class Purpose(models.TextChoices):
        VERIFY_EMAIL = "verify_email"
        RESET_PASSWORD = "reset_password"

    user = models.ForeignKey(User, on_delete=models.CASCADE)
    purpose = models.CharField(max_length=20, choices=Purpose.choices)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    @classmethod
    def issue(cls, user, purpose, ttl: timedelta) -> str:
        raw = secrets.token_urlsafe(32)
        cls.objects.create(user=user, purpose=purpose, token_hash=AuthToken.hash(raw), expires_at=timezone.now() + ttl)
        return raw

    @classmethod
    def consume(cls, raw: str, purpose):
        now = timezone.now()
        code = cls.objects.select_related("user").filter(token_hash=AuthToken.hash(raw), purpose=purpose, used_at__isnull=True, expires_at__gt=now).first()
        if code:
            code.used_at = now
            code.save(update_fields=["used_at"])
            return code.user
        return None


class LoginEvent(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    email = models.CharField(max_length=254)
    ip = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True)
    success = models.BooleanField()
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "вход"
        verbose_name_plural = "журнал входов"
        ordering = ["-at"]


class AuditLog(models.Model):
    """Append-only record of staff and system actions that change money, statuses or access."""

    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    action = models.CharField(max_length=60)
    entity = models.CharField(max_length=60)
    entity_id = models.CharField(max_length=64)
    before = models.JSONField(null=True, blank=True)
    after = models.JSONField(null=True, blank=True)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "запись аудита"
        verbose_name_plural = "журнал аудита"
        ordering = ["-at"]

    @classmethod
    def write(cls, actor, action, obj, before=None, after=None):
        return cls.objects.create(actor=actor if getattr(actor, "pk", None) else None, action=action, entity=obj._meta.label, entity_id=str(obj.pk), before=before, after=after)
