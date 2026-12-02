import { notFound } from "next/navigation";
import { isLocale, locales } from "@/i18n/config";
import { getDict } from "@/i18n";
import { getTour, tours } from "@/lib/mock/data";
import TourDetail from "@/components/TourDetail";

export function generateStaticParams() {
  return locales.flatMap((locale) => tours.map((t) => ({ locale, slug: t.slug })));
}

export default async function PublicTour({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: raw, slug } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const t = getTour(slug);
  if (!t) notFound();
  return (
    <main id="main" className="container page">
      <TourDetail t={t} locale={locale} d={getDict(locale)} base={`/${locale}`} partner={false} />
    </main>
  );
}
