import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import BookingPage from "@/components/app/BookingPage";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return <Suspense fallback={<p className="muted">{d.common.loading}</p>}><BookingPage d={d} locale={locale} /></Suspense>;
}
