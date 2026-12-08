"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getTour } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import TourDetail from "./TourDetail";
import { Loading, LoadError } from "./Load";

/** Tour page addressed as …/tour/?slug=…, so new tours added in the admin appear without rebuilding the site. */
export default function TourPage({ d, locale, base, partner }: { d: Dict; locale: Locale; base: string; partner: boolean }) {
  const slug = useSearchParams().get("slug") ?? "";
  const t = useLoad(() => getTour(slug, partner), slug);
  if (t.error) return <LoadError d={d} error={t.error} retry={t.reload} />;
  if (t.loading) return <Loading d={d} />;
  if (!t.data) {
    return (
      <div className="empty">
        <h1 className="empty-title">{d.x.notFound}</h1>
        <p>{d.x.tourGone}</p>
        <Link className="btn btn--quiet" href={`${base}/tours`}>{d.catalog.title}</Link>
      </div>
    );
  }
  return <TourDetail t={t.data} locale={locale} d={d} base={base} partner={partner} />;
}
