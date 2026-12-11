"""Messages the API shows to people, in the three site languages. The partner site sends Accept-Language."""
from django.utils.translation import get_language


def L(ru: str, tr: str, en: str) -> str:
    lang = (get_language() or "ru")[:2]
    return {"tr": tr, "en": en}.get(lang, ru)
