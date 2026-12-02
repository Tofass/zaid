"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { tours } from "@/lib/mock/data";
import { BASE } from "@/lib/base";
import TourTable from "./TourTable";
import CatalogFilters, { applyFilters, type Filters } from "./CatalogFilters";

/** Filters live in the URL and are applied in the browser, so the catalogue works as a static page. */
export default function CatalogView({ d, locale, base, showPrices, note }: { d: Dict; locale: Locale; base: string; showPrices: boolean; note?: React.ReactNode }) {
  const sp = useSearchParams();
  const f: Filters = { resort: sp.get("resort") ?? undefined, cat: sp.get("cat") ?? undefined, q: sp.get("q") ?? undefined, date: sp.get("date") ?? undefined };
  const list = applyFilters(tours, f, locale);
  return (
    <>
      <CatalogFilters key={sp.toString()} f={f} d={d} locale={locale} action={`${BASE}${base}/tours/`} />
      {note}
      <p className="muted count" aria-live="polite">{d.catalog.found}: {list.length}</p>
      {list.length ? (
        <TourTable tours={list} locale={locale} d={d} base={base} showPrices={showPrices} />
      ) : (
        <div className="empty">
          <h2 className="empty-title">{d.catalog.emptyTitle}</h2>
          <p>{d.catalog.emptyText}</p>
          <Link className="btn btn--quiet" href={`${base}/tours`}>{d.catalog.reset}</Link>
        </div>
      )}
    </>
  );
}
