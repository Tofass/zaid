"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useCatalogue } from "@/lib/useApi";
import LoadState from "./LoadState";
import { BASE } from "@/lib/base";
import TourTable from "./TourTable";
import CatalogFilters, { applyFilters, districtOf, type Filters } from "./CatalogFilters";
import { DISTRICT_CONTEXT_KEY } from "@/lib/geo";

/** The catalogue comes from the server (with prices for an approved partner); filters live in the URL and are applied in the browser. */
export default function CatalogView({ d, locale, base, showPrices, note }: { d: Dict; locale: Locale; base: string; showPrices: boolean; note?: React.ReactNode }) {
  const sp = useSearchParams();
  const f: Filters = { resort: sp.get("resort") ?? undefined, cat: sp.get("cat") ?? undefined, q: sp.get("q") ?? undefined, date: sp.get("date") ?? undefined, district: sp.get("district") ?? undefined };
  const cat = useCatalogue();
  const list = applyFilters(cat.data?.tours ?? [], f, locale);
  // The district does not narrow the tours (which districts each tour collects from is not known yet):
  // it is carried to the booking form as the hotel search's starting district.
  const district = districtOf(f);
  useEffect(() => {
    if (district) window.sessionStorage.setItem(DISTRICT_CONTEXT_KEY, district);
    else if (f.resort) window.sessionStorage.removeItem(DISTRICT_CONTEXT_KEY);
  }, [district, f.resort]);
  return (
    <>
      <CatalogFilters key={sp.toString()} f={f} d={d} locale={locale} action={`${BASE}${base}/tours/`} />
      {note}
      {district && <p className="notice page-note">{d.catalog.districtNote}</p>}
      {cat.data?.sample && <p className="notice notice--warn page-note">{d.common.sampleNote}</p>}
      {!cat.data ? <LoadState d={d} error={cat.error} reload={cat.reload} /> : <>
      <p className="muted count" aria-live="polite">{d.catalog.found}: {list.length}</p>
      {list.length ? (
        <TourTable tours={list} locale={locale} d={d} base={base} showPrices={showPrices && !!cat.data?.prices} />
      ) : (
        <div className="empty">
          <h2 className="empty-title">{d.catalog.emptyTitle}</h2>
          <p>{d.catalog.emptyText}</p>
          <Link className="btn btn--quiet" href={`${base}/tours`}>{d.catalog.reset}</Link>
        </div>
      )}
      </>}
    </>
  );
}
