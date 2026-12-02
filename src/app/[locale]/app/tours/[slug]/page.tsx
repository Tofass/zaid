import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { getTour } from "@/lib/mock/data";
import TourDetail from "@/components/TourDetail";

export default async function AppTour({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: raw, slug } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const t = getTour(slug);
  if (!t) notFound();
  return <TourDetail t={t} locale={locale} d={getDict(locale)} base={`/${locale}/app`} partner />;
}
