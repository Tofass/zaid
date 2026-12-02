import Link from "next/link";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { tours } from "@/lib/mock/data";
import TourTable from "@/components/TourTable";
import CatalogFilters, { applyFilters, type Filters } from "@/components/CatalogFilters";

export default async function AppCatalog({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Filters> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const f = await searchParams;
  const b = `/${locale}/app`;
  const list = applyFilters(tours, f, locale);
  return (
    <>
      <div className="app-head"><h1 className="app-title">{d.catalog.title}</h1></div>
      <CatalogFilters f={f} d={d} locale={locale} action={`${b}/tours`} />
      <p className="muted count">{d.catalog.found}: {list.length}</p>
      {list.length ? (
        <TourTable tours={list} locale={locale} d={d} base={b} showPrices />
      ) : (
        <div className="empty">
          <h2 className="empty-title">{d.catalog.emptyTitle}</h2>
          <p>{d.catalog.emptyText}</p>
          <Link className="btn btn--quiet" href={`${b}/tours`}>{d.catalog.reset}</Link>
        </div>
      )}
    </>
  );
}
