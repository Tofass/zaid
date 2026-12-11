"""E-mails about accounts: a new application for staff, a decision for the partner, a password reset link.

Mail is a courtesy channel: a mail server that is down must never break registration or a manager's click,
so every send here swallows its error and writes it to the log instead.
"""
import logging

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from .models import User

log = logging.getLogger(__name__)

BRAND = "EL-ZA Tours"


def _lang(user: User) -> str:
    return user.preferred_language if user.preferred_language in ("ru", "tr", "en") else "ru"


def _send(subject: str, body: str, to: list[str]) -> bool:
    to = [x for x in to if x]
    if not to:
        return False
    try:
        send_mail(f"{BRAND}: {subject}", body, settings.DEFAULT_FROM_EMAIL, to)
        return True
    except Exception:  # any mail failure: wrong password, timeout, refused recipient
        log.exception("mail not sent: %s", subject)
        return False


def new_application(user: User, admin_url: str) -> bool:
    """Tells the managers that somebody is waiting for approval."""
    p = getattr(user, "partner", None)
    lines = [
        "Новая заявка партнёра.", "",
        f"Имя: {user.full_name}", f"E-mail: {user.email}", f"Телефон: {user.phone or '—'}", f"Страна: {user.country or '—'}",
        f"Профессия: {p.profession if p else '—'}", f"Компания: {(p.company_name if p else '') or '—'}", "",
        f"Открыть в админке: {admin_url}",
    ]
    return _send("новая заявка партнёра", "\n".join(lines), settings.STAFF_NOTIFY_EMAILS)


STATUS_MAIL = {
    User.Status.ACTIVE: {
        "ru": ("аккаунт одобрен", "Здравствуйте, {name}!\n\nВаш аккаунт одобрен. Партнёрские цены и бронирование открыты:\n{site}/ru/login/"),
        "tr": ("hesabınız onaylandı", "Merhaba {name},\n\nHesabınız onaylandı. Partner fiyatları ve rezervasyon açıldı:\n{site}/tr/login/"),
        "en": ("your account is approved", "Hello {name},\n\nYour account is approved. Partner prices and booking are open:\n{site}/en/login/"),
    },
    User.Status.INFO_REQUESTED: {
        "ru": ("нужны дополнительные данные", "Здравствуйте, {name}!\n\nЧтобы одобрить заявку, нам нужны документы или уточнения. Войдите и загрузите документ:\n{site}/ru/login/"),
        "tr": ("ek bilgi gerekiyor", "Merhaba {name},\n\nBaşvurunuzu onaylamak için belge veya ek bilgi gerekiyor. Giriş yapıp belgeyi yükleyin:\n{site}/tr/login/"),
        "en": ("we need more details", "Hello {name},\n\nTo approve your application we need documents or more details. Log in and upload a document:\n{site}/en/login/"),
    },
    User.Status.REJECTED: {
        "ru": ("заявка отклонена", "Здравствуйте, {name}!\n\nМы не смогли одобрить вашу заявку. Если это ошибка, ответьте на это письмо или напишите в поддержку."),
        "tr": ("başvurunuz reddedildi", "Merhaba {name},\n\nBaşvurunuzu onaylayamadık. Bir hata olduğunu düşünüyorsanız bu e-postayı yanıtlayın veya destek ekibine yazın."),
        "en": ("your application was declined", "Hello {name},\n\nWe could not approve your application. If this is a mistake, reply to this e-mail or contact support."),
    },
}


def status_changed(user: User, site: str) -> bool:
    """Tells the partner what the manager decided. Blocking is deliberately silent."""
    texts = STATUS_MAIL.get(user.status)
    if not texts:
        return False
    subject, body = texts[_lang(user)]
    return _send(subject, body.format(name=user.first_name or user.email, site=site), [user.email])


RESET_MAIL = {
    "ru": ("сброс пароля", "Здравствуйте!\n\nЧтобы задать новый пароль, откройте ссылку (действует {hours} ч):\n{link}\n\nЕсли вы не просили сбросить пароль, ничего не делайте: старый пароль продолжит работать."),
    "tr": ("şifre sıfırlama", "Merhaba,\n\nYeni şifre belirlemek için bağlantıyı açın ({hours} saat geçerlidir):\n{link}\n\nŞifre sıfırlama talebinde bulunmadıysanız hiçbir şey yapmayın: eski şifreniz geçerli kalır."),
    "en": ("password reset", "Hello,\n\nOpen this link to set a new password (valid for {hours} h):\n{link}\n\nIf you did not ask for a reset, do nothing: your old password keeps working."),
}


def password_reset(user: User, site: str) -> bool:
    lang = _lang(user)
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    subject, body = RESET_MAIL[lang]
    link = f"{site}/{lang}/reset/?uid={uid}&token={token}"
    return _send(subject, body.format(link=link, hours=settings.PASSWORD_RESET_TIMEOUT // 3600), [user.email])
