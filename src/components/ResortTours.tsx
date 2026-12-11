"use client";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useCatalogue } from "@/lib/useApi";
import LoadState from "./LoadState";
import TourTable from "./TourTable";

/** The tours of one resort, taken from the live catalogue. */
export default function ResortTours({ d, locale, resort, base }: { d: Dict; locale: Locale; resort: string; base: string }) {
  const cat = useCatalogue();
  if (!cat.data) return <LoadState d={d} error={cat.error} reload={cat.reload} />;
  const list = cat.data.tours.filter((t) => t.resort === resort);
  return list.length ? <TourTable tours={list} locale={locale} d={d} base={base} showPrices={false} /> : <p className="muted">{d.catalog.emptyTitle}</p>;
}
