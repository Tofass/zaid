from datetime import timedelta

from django.conf import settings
from django.contrib.auth import password_validation
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from catalog.models import Resort

from .models import AuthToken, LoginEvent, OneTimeCode, PartnerProfile, Referral, User


class LoginThrottle(AnonRateThrottle):
    scope = "login"


class RegisterThrottle(AnonRateThrottle):
    scope = "register"


def normalize_phone(raw: str) -> str:
    digits = "".join(c for c in raw if c.isdigit())
    if raw.strip().startswith("00"):
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith("5"):  # Turkish mobile without country code
        digits = "90" + digits
    if not 8 <= len(digits) <= 15:
        raise serializers.ValidationError("phone_invalid")
    return "+" + digits


class RegisterIn(serializers.Serializer):
    first_name = serializers.CharField(max_length=80)
    last_name = serializers.CharField(max_length=80)
    phone = serializers.CharField(max_length=32)
    email = serializers.EmailField()
    password = serializers.CharField(min_length=10, max_length=128, write_only=True)
    country = serializers.CharField(max_length=80)
    region = serializers.SlugRelatedField(slug_field="slug", queryset=Resort.objects.all())
    company = serializers.CharField(max_length=160, required=False, allow_blank=True)
    profession = serializers.CharField(max_length=60)
    language = serializers.ChoiceField(choices=User.Lang.choices, default="ru")
    ref = serializers.CharField(max_length=16, required=False, allow_blank=True)
    rules = serializers.BooleanField()

    def validate_phone(self, v):
        return normalize_phone(v)

    def validate_email(self, v):
        return v.strip().lower()

    def validate_rules(self, v):
        if not v:
            raise serializers.ValidationError("rules_required")
        return v

    def validate_ref(self, v):
        v = (v or "").strip().upper()
        if v and not PartnerProfile.objects.filter(referral_code=v).exists():
            raise serializers.ValidationError("ref_unknown")
        return v

    def validate(self, data):
        try:
            password_validation.validate_password(data["password"], User(email=data["email"], first_name=data["first_name"], last_name=data["last_name"]))
        except Exception as e:  # noqa: BLE001
            raise serializers.ValidationError({"password": ["password_weak"]}) from e
        if User.objects.filter(email=data["email"]).exists():
            raise serializers.ValidationError({"email": ["email_taken"]})
        if User.objects.filter(phone=data["phone"]).exists():
            raise serializers.ValidationError({"phone": ["phone_taken"]})
        return data


def me_payload(u: User) -> dict:
    p = getattr(u, "partner", None)
    return {
        "id": str(u.id),
        "email": u.email,
        "emailVerified": bool(u.email_verified_at),
        "phone": u.phone or "",
        "firstName": u.first_name,
        "lastName": u.last_name,
        "language": u.preferred_language,
        "country": u.country,
        "status": u.status,
        "statusNote": u.status_note,
        "isStaff": u.is_staff,
        "partner": p and {
            "region": p.work_resort_id,
            "company": p.company_name,
            "profession": p.profession,
            "referralCode": p.referral_code if u.status == User.Status.ACTIVE else None,
        },
    }


def send_verification(u: User):
    raw = OneTimeCode.issue(u, OneTimeCode.Purpose.VERIFY_EMAIL, timedelta(days=3))
    link = f"{settings.SITE_URL}/{u.preferred_language}/verify?token={raw}"
    send_mail("EL-ZA Tours: подтвердите e-mail", f"Чтобы подтвердить адрес, откройте ссылку:\n{link}\n\nСсылка действует 3 дня.", None, [u.email], fail_silently=True)


def issue_token(request, u: User) -> str:
    return AuthToken.issue(u, request.META.get("HTTP_USER_AGENT", ""))


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([RegisterThrottle])
def register(request):
    s = RegisterIn(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    try:
        with transaction.atomic():
            u = User.objects.create_user(
                d["email"], d["password"], first_name=d["first_name"].strip(), last_name=d["last_name"].strip(),
                phone=d["phone"], country=d["country"].strip(), preferred_language=d["language"], accepted_rules_at=timezone.now(),
            )
            PartnerProfile.objects.create(user=u, work_resort=d["region"], company_name=d.get("company", "").strip(), profession=d["profession"])
            if d.get("ref"):
                referrer = PartnerProfile.objects.get(referral_code=d["ref"]).user
                Referral.objects.create(referrer=referrer, referred=u)
    except IntegrityError:
        return Response({"email": ["email_taken"]}, status=status.HTTP_400_BAD_REQUEST)
    send_verification(u)
    return Response({"token": issue_token(request, u), "me": me_payload(u)}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login(request):
    email = str(request.data.get("email", "")).strip().lower()
    password = str(request.data.get("password", ""))
    if "@" in email:
        u = User.objects.filter(email=email).first()
    else:  # the form says "phone or e-mail"
        try:
            u = User.objects.filter(phone=normalize_phone(email)).first()
        except serializers.ValidationError:
            u = None
    ok = bool(u and u.is_active and u.check_password(password) and u.status != User.Status.BLOCKED)
    LoginEvent.objects.create(user=u, email=email[:254], ip=request.META.get("REMOTE_ADDR"), user_agent=request.META.get("HTTP_USER_AGENT", "")[:255], success=ok)
    if not ok:
        return Response({"error": "bad_credentials"}, status=status.HTTP_400_BAD_REQUEST)
    return Response({"token": issue_token(request, u), "me": me_payload(u)})


@api_view(["POST"])
def logout(request):
    request.auth_token.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


class ProfileIn(serializers.Serializer):
    first_name = serializers.CharField(max_length=80, required=False)
    last_name = serializers.CharField(max_length=80, required=False)
    phone = serializers.CharField(max_length=32, required=False)
    country = serializers.CharField(max_length=80, required=False, allow_blank=True)
    language = serializers.ChoiceField(choices=User.Lang.choices, required=False)
    region = serializers.SlugRelatedField(slug_field="slug", queryset=Resort.objects.all(), required=False)
    company = serializers.CharField(max_length=160, required=False, allow_blank=True)
    current_password = serializers.CharField(required=False, allow_blank=True)
    new_password = serializers.CharField(required=False, allow_blank=True, max_length=128)

    def validate_phone(self, v):
        return normalize_phone(v)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def me(request):
    u: User = request.user
    if request.method == "GET":
        return Response(me_payload(u))
    s = ProfileIn(data=request.data, partial=True)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    if "phone" in d and User.objects.exclude(pk=u.pk).filter(phone=d["phone"]).exists():
        return Response({"phone": ["phone_taken"]}, status=status.HTTP_400_BAD_REQUEST)
    if d.get("new_password"):
        if not u.check_password(d.get("current_password", "")):
            return Response({"current_password": ["password_wrong"]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            password_validation.validate_password(d["new_password"], u)
        except Exception:  # noqa: BLE001
            return Response({"new_password": ["password_weak"]}, status=status.HTTP_400_BAD_REQUEST)
        u.set_password(d["new_password"])
        AuthToken.objects.filter(user=u).exclude(pk=request.auth_token.pk).delete()
    for src, dst in (("first_name", "first_name"), ("last_name", "last_name"), ("phone", "phone"), ("country", "country"), ("language", "preferred_language")):
        if src in d:
            setattr(u, dst, d[src])
    u.save()
    p = getattr(u, "partner", None)
    if p and ("region" in d or "company" in d):
        if "region" in d:
            p.work_resort = d["region"]
        if "company" in d:
            p.company_name = d["company"]
        p.save()
    return Response(me_payload(u))


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def verify_email(request):
    u = OneTimeCode.consume(str(request.data.get("token", "")), OneTimeCode.Purpose.VERIFY_EMAIL)
    if not u:
        return Response({"error": "link_invalid"}, status=status.HTTP_400_BAD_REQUEST)
    u.email_verified_at = timezone.now()
    u.save(update_fields=["email_verified_at"])
    return Response({"ok": True})


@api_view(["POST"])
def resend_verification(request):
    if not request.user.email_verified_at:
        send_verification(request.user)
    return Response({"ok": True})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([RegisterThrottle])
def password_reset(request):
    """Always answers ok, so the form cannot be used to find out who has an account."""
    u = User.objects.filter(email=str(request.data.get("email", "")).strip().lower(), is_active=True).first()
    if u:
        raw = OneTimeCode.issue(u, OneTimeCode.Purpose.RESET_PASSWORD, timedelta(hours=2))
        link = f"{settings.SITE_URL}/{u.preferred_language}/reset?token={raw}"
        send_mail("EL-ZA Tours: новый пароль", f"Чтобы задать новый пароль, откройте ссылку:\n{link}\n\nСсылка действует 2 часа. Если вы не просили сброс, ничего не делайте.", None, [u.email], fail_silently=True)
    return Response({"ok": True})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def password_reset_confirm(request):
    password = str(request.data.get("password", ""))
    if len(password) < 10:
        return Response({"password": ["password_weak"]}, status=status.HTTP_400_BAD_REQUEST)
    u = OneTimeCode.consume(str(request.data.get("token", "")), OneTimeCode.Purpose.RESET_PASSWORD)
    if not u:
        return Response({"error": "link_invalid"}, status=status.HTTP_400_BAD_REQUEST)
    u.set_password(password)
    u.email_verified_at = u.email_verified_at or timezone.now()  # they proved they read this inbox
    u.save()
    AuthToken.objects.filter(user=u).delete()
    return Response({"token": issue_token(request, u), "me": me_payload(u)})
