import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import TourView from "@/components/TourView";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <main id="main" className="container page">
      <Suspense fallback={<p className="muted">{d.common.loading}</p>}><TourView d={d} locale={locale} base={`/${locale}`} partner={false} /></Suspense>
    </main>
  );
}
