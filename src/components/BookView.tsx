"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { useCatalogue } from "@/lib/useApi";
import BookingForm from "./BookingForm";
import LoadState from "./LoadState";

/** The booking screen for the offer named in ?offer=. */
export default function BookView({ d, locale }: { d: Dict; locale: Locale }) {
  const offerId = useSearchParams().get("offer");
  const cat = useCatalogue();
  const b = `/${locale}/app`;
  if (!cat.data) return <LoadState d={d} error={cat.error} reload={cat.reload} />;
  const tour = cat.data.tours.find((t) => t.offers.some((o) => o.id === offerId));
  const offer = tour?.offers.find((o) => o.id === offerId);
  if (!tour || !offer) {
    return (
      <div className="empty">
        <h1 className="empty-title">{d.catalog.emptyTitle}</h1>
        <Link className="btn btn--quiet" href={`${b}/tours`}>{d.catalog.title}</Link>
      </div>
    );
  }
  return (
    <>
      <nav className="crumbs" aria-label="breadcrumbs"><Link className="link" href={`${b}/tours/view?slug=${tour.slug}`}>{tx(tour.title, locale)}</Link></nav>
      <div className="app-head"><h1 className="app-title">{d.booking.title}</h1></div>
      <BookingForm d={d} locale={locale} base={b} tour={tour} offer={offer} />
    </>
  );
}
