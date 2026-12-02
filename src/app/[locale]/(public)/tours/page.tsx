import Link from "next/link";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { tours } from "@/lib/mock/data";
import TourTable from "@/components/TourTable";
import CatalogFilters, { applyFilters } from "@/components/CatalogFilters";

type SP = Promise<{ resort?: string; cat?: string; q?: string; date?: string }>;

export default async function PublicCatalog({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SP }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const f = await searchParams;
  const list = applyFilters(tours, f, locale);
  const p = `/${locale}`;
  return (
    <main id="main" className="container page">
      <div className="page-head">
        <h1 className="page-title">{d.catalog.title}</h1>
        <p className="lead">{d.catalog.publicLede}</p>
      </div>
      <CatalogFilters f={f} d={d} locale={locale} action={`${p}/tours`} />
      <p className="notice page-note">{d.common.loginToSee} <Link className="link" href={`${p}/register`}>{d.nav.apply}</Link></p>
      <p className="muted count">{d.catalog.found}: {list.length}</p>
      {list.length ? (
        <TourTable tours={list} locale={locale} d={d} base={p} showPrices={false} />
      ) : (
        <div className="empty">
          <h2 className="empty-title">{d.catalog.emptyTitle}</h2>
          <p>{d.catalog.emptyText}</p>
          <Link className="btn btn--quiet" href={`${p}/tours`}>{d.catalog.reset}</Link>
        </div>
      )}
    </main>
  );
}
