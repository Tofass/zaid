import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import CatalogView from "@/components/CatalogView";

export default async function AppCatalog({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <>
      <div className="app-head"><h1 className="app-title">{d.catalog.title}</h1></div>
      <Suspense fallback={<p className="muted">{d.common.loading}</p>}>
        <CatalogView d={d} locale={locale} base={`/${locale}/app`} showPrices />
      </Suspense>
    </>
  );
}
