import Link from "next/link";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import CatalogView from "@/components/CatalogView";

export default async function PublicCatalog({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const p = `/${locale}`;
  return (
    <main id="main" className="container page">
      <div className="page-head">
        <h1 className="page-title">{d.catalog.title}</h1>
        <p className="lead">{d.catalog.publicLede}</p>
      </div>
      <Suspense fallback={<p className="muted">{d.common.loading}</p>}>
        <CatalogView d={d} locale={locale} base={p} showPrices={false}
          note={<p className="notice page-note">{d.common.loginToSee} <Link className="link" href={`${p}/register`}>{d.nav.apply}</Link></p>} />
      </Suspense>
    </main>
  );
}
