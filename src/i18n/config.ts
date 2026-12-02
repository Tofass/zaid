export const locales = ["ru", "tr", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ru";
export const localeNames: Record<Locale, string> = { ru: "Русский", tr: "Türkçe", en: "English" };
export const isLocale = (v: string): v is Locale => (locales as readonly string[]).includes(v);
export type L10n = Record<Locale, string>;
export const tx = (v: L10n, l: Locale) => v[l] ?? v.ru;
