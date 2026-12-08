import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import BookPage from "@/components/app/BookPage";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return <Suspense fallback={<p className="muted">{d.common.loading}</p>}><BookPage d={d} locale={locale} /></Suspense>;
}
