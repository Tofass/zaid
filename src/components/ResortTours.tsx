"use client";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getTours } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import TourTable from "./TourTable";
import { Loading, LoadError } from "./Load";

export default function ResortTours({ d, locale, resort }: { d: Dict; locale: Locale; resort: string }) {
  const tours = useLoad(() => getTours(false));
  if (tours.error) return <LoadError d={d} error={tours.error} retry={tours.reload} />;
  if (!tours.data) return <Loading d={d} />;
  return <TourTable tours={tours.data.filter((x) => x.resort === resort)} locale={locale} d={d} base={`/${locale}`} showPrices={false} />;
}
