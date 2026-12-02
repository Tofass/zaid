import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export default async function PublicLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <>
      <SiteHeader locale={locale} d={d} />
      {children}
      <SiteFooter locale={locale} d={d} />
    </>
  );
}
