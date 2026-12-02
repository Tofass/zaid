import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { findOffer, pointsLedger, pointsSummary } from "@/lib/mock/data";
import BookingForm from "@/components/BookingForm";

export default async function Book({ params }: { params: Promise<{ locale: string; offerId: string }> }) {
  const { locale: raw, offerId } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const hit = findOffer(offerId);
  if (!hit) notFound();
  const { tour, offer } = hit;
  const b = `/${locale}/app`;
  return (
    <>
      <nav className="crumbs" aria-label="breadcrumbs"><Link className="link" href={`${b}/tours/${tour.slug}`}>{tx(tour.title, locale)}</Link></nav>
      <div className="app-head"><h1 className="app-title">{d.booking.title}</h1></div>
      <BookingForm
        d={d}
        base={b}
        tourTitle={tx(tour.title, locale)}
        brand={offer.brand}
        days={tour.days}
        price={offer.partnerPrice}
        cancellation={tx(offer.cancellation, locale)}
        pointsAvailable={pointsSummary(pointsLedger).available}
      />
    </>
  );
}
