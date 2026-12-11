import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import VoucherCheckView from "@/components/VoucherCheckView";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <main id="main" className="container page auth auth--narrow">
      <Suspense fallback={<p className="muted">{d.common.loading}</p>}><VoucherCheckView d={d} locale={locale} /></Suspense>
    </main>
  );
}
