"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useCatalogue } from "@/lib/useApi";
import LoadState from "./LoadState";
import TourDetail from "./TourDetail";

/** One tour, found in the catalogue by ?slug=. A tour added in the admin opens here without rebuilding the site. */
export default function TourView({ d, locale, base, partner }: { d: Dict; locale: Locale; base: string; partner: boolean }) {
  const slug = useSearchParams().get("slug");
  const cat = useCatalogue();
  if (!cat.data) return <LoadState d={d} error={cat.error} reload={cat.reload} />;
  const t = cat.data.tours.find((x) => x.slug === slug);
  if (!t) {
    return (
      <div className="empty">
        <h1 className="empty-title">{d.catalog.emptyTitle}</h1>
        <Link className="btn btn--quiet" href={`${base}/tours`}>{d.catalog.title}</Link>
      </div>
    );
  }
  return <TourDetail t={t} locale={locale} d={d} base={base} partner={partner && cat.data.prices} />;
}
