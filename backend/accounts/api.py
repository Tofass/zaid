import ipaddress
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import permissions, serializers, status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response

from catalog.models import LANGS, Resort
from bookings.services import frontend_url
from config.api import AuthThrottle

from . import mail
from .models import LoginEvent, PartnerProfile, Referral, User, UserDocument, normalize_phone
from config.i18n import L

CHANNELS = ("inapp", "email", "telegram", "whatsapp")
LOCK_AFTER, LOCK_WINDOW = 10, timedelta(minutes=15)
DOC_TYPES = {"pdf": b"%PDF", "jpg": b"\xff\xd8\xff", "jpeg": b"\xff\xd8\xff", "png": b"\x89PNG"}


def user_out(user: User) -> dict:
    p = getattr(user, "partner", None)
    return {
        "id": str(user.id), "email": user.email, "phone": user.phone or "",
        "firstName": user.first_name, "lastName": user.last_name,
        "language": user.preferred_language, "country": user.country, "status": user.status,
        "isPartner": p is not None,
        "company": p.company_name if p else "", "profession": p.profession if p else "",
        "region": (p.work_resort_id or "") if p else "",
        "referralCode": p.referral_code if p else "",
        "notifyChannels": p.notify_channels if p else [],
    }


def fresh_token(user: User) -> str:
    """One token per user: issuing a new one signs every other device out."""
    Token.objects.filter(user=user).delete()
    return Token.objects.create(user=user).key


class RegisterIn(serializers.Serializer):
    firstName = serializers.CharField(max_length=80)
    lastName = serializers.CharField(max_length=80)
    phone = serializers.CharField(max_length=30)
    email = serializers.EmailField()
    password = serializers.CharField(max_length=128, trim_whitespace=False)
    country = serializers.CharField(max_length=80)
    region = serializers.SlugField()
    company = serializers.CharField(max_length=160, required=False, allow_blank=True)
    profession = serializers.CharField(max_length=80)
    language = serializers.ChoiceField(choices=LANGS, default="ru")
    ref = serializers.CharField(max_length=32, required=False, allow_blank=True)
    rules = serializers.BooleanField()

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError(L("Этот e-mail уже зарегистрирован. Войдите в аккаунт.", "Bu e-posta zaten kayıtlı. Hesabınıza giriş yapın.", "This e-mail is already registered. Log in instead."), code="taken")
        return value

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if len(phone.lstrip("+")) < 8:
            raise serializers.ValidationError(L("Укажите номер с кодом страны, например +90 5__ ___ __ __.", "Numarayı ülke koduyla yazın, örneğin +90 5__ ___ __ __.", "Enter the number with its country code, for example +90 5__ ___ __ __."))
        if User.objects.filter(phone=phone).exists():
            raise serializers.ValidationError(L("Этот телефон уже зарегистрирован. Войдите в аккаунт.", "Bu telefon zaten kayıtlı. Hesabınıza giriş yapın.", "This phone is already registered. Log in instead."), code="taken")
        return phone

    def validate_password(self, value):
        try:
            password_validation.validate_password(value)
        except DjangoValidationError as e:
            raise serializers.ValidationError(e.messages[0])
        return value

    def validate_region(self, value):
        if not Resort.objects.filter(pk=value).exists():
            raise serializers.ValidationError(L("Выберите регион из списка.", "Listeden bir bölge seçin.", "Choose a region from the list."))
        return value

    def validate_rules(self, value):
        if not value:
            raise serializers.ValidationError(L("Без согласия с правилами заявку отправить нельзя.", "Kuralları kabul etmeden başvuru gönderilemez.", "The application cannot be sent without accepting the rules."))
        return value

    def validate_ref(self, value):
        code = value.strip().upper()
        if not code:
            return None
        profile = PartnerProfile.objects.filter(referral_code=code).select_related("user").first()
        if profile is None:
            raise serializers.ValidationError(L("Такого кода нет. Проверьте код или оставьте поле пустым.", "Böyle bir kod yok. Kodu kontrol edin veya alanı boş bırakın.", "There is no such code. Check it or leave the field empty."))
        return profile.user


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def register(request):
    s = RegisterIn(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    with transaction.atomic():
        user = User.objects.create_user(
            d["email"], d["password"], phone=d["phone"], first_name=d["firstName"].strip(), last_name=d["lastName"].strip(),
            preferred_language=d["language"], country=d["country"].strip(), status=User.Status.PENDING,
        )
        PartnerProfile.objects.create(
            user=user, work_resort_id=d["region"], company_name=d.get("company", "").strip(), profession=d["profession"].strip(),
            notify_channels=["inapp", "email"], rules_accepted_at=timezone.now(),
        )
        if d.get("ref"):
            Referral.objects.create(referrer=d["ref"], referred=user)
    mail.new_application(user, request.build_absolute_uri(f"/admin/accounts/user/{user.pk}/change/"))
    return Response({"token": fresh_token(user), "user": user_out(user)}, status=status.HTTP_201_CREATED)


def _client_ip(request):
    """The visitor's address for the login journal. Behind the host's proxy REMOTE_ADDR is always 127.0.0.1,
    so the first address of X-Forwarded-For is taken. A visitor can forge that header: the journal is a hint, not proof."""
    first = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
    try:
        ipaddress.ip_address(first)
        return first
    except ValueError:
        return request.META.get("REMOTE_ADDR")


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def login(request):
    raw = str(request.data.get("login", "")).strip()
    password = str(request.data.get("password", ""))
    if not raw or not password:
        return Response({"code": "required", "detail": L("Введите логин и пароль.", "Kullanıcı adı ve şifreyi girin.", "Enter your login and password.")}, status=400)
    key = raw.lower() if "@" in raw else normalize_phone(raw)
    recent_fails = LoginEvent.objects.filter(login=key, success=False, at__gte=timezone.now() - LOCK_WINDOW).count()
    if recent_fails >= LOCK_AFTER:
        return Response({"code": "locked", "detail": L("Слишком много попыток. Подождите 15 минут.", "Çok fazla deneme. 15 dakika bekleyin.", "Too many attempts. Wait 15 minutes.")}, status=429)
    user = User.objects.filter(email=key).first() if "@" in raw else (User.objects.filter(phone=key).first() if key else None)
    ok = bool(user and user.is_active and user.check_password(password))
    LoginEvent.objects.create(user=user, login=key[:254], ip=_client_ip(request), user_agent=request.META.get("HTTP_USER_AGENT", "")[:255], success=ok)
    if not ok:
        # The same answer for a wrong password and an unknown login, so the form does not reveal who is registered.
        return Response({"code": "bad_credentials", "detail": L("Неверный логин или пароль.", "Kullanıcı adı veya şifre hatalı.", "Wrong login or password.")}, status=400)
    if user.status == User.Status.BLOCKED:
        return Response({"code": "blocked", "detail": L("Аккаунт заблокирован. Напишите в поддержку.", "Hesap engellendi. Destek ekibine yazın.", "The account is blocked. Contact support.")}, status=403)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_out(user)})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def password_reset(request):
    """Always answers the same, whether the e-mail is registered or not, so the form does not reveal who is."""
    email = str(request.data.get("email", "")).strip().lower()
    user = User.objects.filter(email=email, is_active=True).first() if email else None
    if user is not None and user.status != User.Status.BLOCKED and user.has_usable_password():
        mail.password_reset(user, frontend_url(request))
    return Response(status=204)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AuthThrottle])
def password_reset_confirm(request):
    expired = L("Ссылка устарела или уже использована. Запросите новую.", "Bağlantının süresi dolmuş veya kullanılmış. Yenisini isteyin.", "The link has expired or was already used. Request a new one.")
    try:
        user = User.objects.filter(pk=force_str(urlsafe_base64_decode(str(request.data.get("uid", "")))), is_active=True).first()
    except (ValueError, TypeError, UnicodeDecodeError, DjangoValidationError):
        user = None
    if user is None or not default_token_generator.check_token(user, str(request.data.get("token", ""))):
        return Response({"code": "bad_link", "detail": expired}, status=400)
    new = str(request.data.get("password", ""))
    try:
        password_validation.validate_password(new, user)
    except DjangoValidationError as e:
        return Response({"code": "validation", "detail": e.messages[0], "fields": {"password": e.messages[0]}}, status=400)
    user.set_password(new)  # changing the password also makes this link, and any other, stop working
    user.save(update_fields=["password"])
    Token.objects.filter(user=user).delete()  # every device signs in again with the new password
    return Response(status=204)


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=204)


class MeIn(serializers.Serializer):
    firstName = serializers.CharField(max_length=80, required=False)
    lastName = serializers.CharField(max_length=80, required=False)
    phone = serializers.CharField(max_length=30, required=False)
    language = serializers.ChoiceField(choices=LANGS, required=False)
    company = serializers.CharField(max_length=160, required=False, allow_blank=True)
    region = serializers.SlugField(required=False)
    notifyChannels = serializers.ListField(child=serializers.ChoiceField(choices=CHANNELS), required=False)

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if len(phone.lstrip("+")) < 8:
            raise serializers.ValidationError(L("Укажите номер с кодом страны.", "Numarayı ülke koduyla yazın.", "Enter the number with its country code."))
        if User.objects.filter(phone=phone).exclude(pk=self.context["user"].pk).exists():
            raise serializers.ValidationError(L("Этот телефон уже занят другим аккаунтом.", "Bu telefon başka bir hesapta kullanılıyor.", "This phone belongs to another account."))
        return phone

    def validate_region(self, value):
        if not Resort.objects.filter(pk=value).exists():
            raise serializers.ValidationError(L("Выберите регион из списка.", "Listeden bir bölge seçin.", "Choose a region from the list."))
        return value


@api_view(["GET", "PATCH"])
def me(request):
    user = request.user
    if request.method == "PATCH":
        s = MeIn(data=request.data, context={"user": user})
        s.is_valid(raise_exception=True)
        d = s.validated_data
        for src, dst in (("firstName", "first_name"), ("lastName", "last_name"), ("phone", "phone"), ("language", "preferred_language")):
            if src in d:
                setattr(user, dst, d[src].strip() if isinstance(d[src], str) else d[src])
        user.save()
        p = getattr(user, "partner", None)
        if p is not None:
            if "company" in d:
                p.company_name = d["company"].strip()
            if "region" in d:
                p.work_resort_id = d["region"]
            if "notifyChannels" in d:
                p.notify_channels = sorted(set(d["notifyChannels"]), key=CHANNELS.index)
            p.save()
    return Response(user_out(user))


@api_view(["POST"])
@throttle_classes([AuthThrottle])
def change_password(request):
    user = request.user
    if not user.check_password(str(request.data.get("current", ""))):
        return Response({"code": "validation", "detail": L("Текущий пароль не подходит.", "Mevcut şifre yanlış.", "The current password is wrong."), "fields": {"current": L("Текущий пароль не подходит.", "Mevcut şifre yanlış.", "The current password is wrong.")}}, status=400)
    new = str(request.data.get("new", ""))
    try:
        password_validation.validate_password(new, user)
    except DjangoValidationError as e:
        return Response({"code": "validation", "detail": e.messages[0], "fields": {"new": e.messages[0]}}, status=400)
    user.set_password(new)
    user.save(update_fields=["password"])
    return Response({"token": fresh_token(user)})


@api_view(["POST"])
def reset_sessions(request):
    """Signs every device out, this one included, and hands this one a new token."""
    return Response({"token": fresh_token(request.user)})


def doc_out(d: UserDocument) -> dict:
    return {"id": str(d.id), "name": d.original_name, "status": d.status, "uploadedAt": timezone.localdate(d.uploaded_at).isoformat()}


@api_view(["GET", "POST"])
def documents(request):
    if request.method == "POST":
        f = request.FILES.get("file")
        if f is None:
            return Response({"code": "validation", "detail": L("Файл не выбран.", "Dosya seçilmedi.", "No file chosen.")}, status=400)
        ext = f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
        head = f.read(8)
        f.seek(0)
        if ext not in DOC_TYPES or not head.startswith(DOC_TYPES[ext]):
            return Response({"code": "bad_type", "detail": L("Подходят PDF, JPG и PNG.", "PDF, JPG ve PNG kabul edilir.", "PDF, JPG and PNG are accepted.")}, status=400)
        if f.size > settings.MAX_UPLOAD_BYTES:
            return Response({"code": "too_big", "detail": L("Файл больше 8 МБ.", "Dosya 8 MB'den büyük.", "The file is larger than 8 MB.")}, status=400)
        if request.user.documents.count() >= 20:
            return Response({"code": "too_many", "detail": L("Загружено слишком много документов.", "Çok fazla belge yüklendi.", "Too many documents uploaded.")}, status=400)
        doc = UserDocument.objects.create(user=request.user, file=f, original_name=f.name[:200])
        return Response(doc_out(doc), status=201)
    return Response([doc_out(d) for d in request.user.documents.all()])
