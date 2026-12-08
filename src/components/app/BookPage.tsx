"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { findOffer, getLimits, getPoints } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import type { ResortSlug } from "@/lib/types";
import BookingForm from "../BookingForm";
import { Loading, LoadError } from "../Load";

export default function BookPage({ d, locale }: { d: Dict; locale: Locale }) {
  const offerId = useSearchParams().get("offer") ?? "";
  const b = `/${locale}/app`;
  const data = useLoad(() => Promise.all([findOffer(offerId), getPoints(), getLimits()]), offerId);
  if (data.error) return <LoadError d={d} error={data.error} retry={data.reload} />;
  if (!data.data) return <Loading d={d} />;
  const [hit, pts, limits] = data.data;
  if (!hit) {
    return (
      <div className="empty">
        <h1 className="empty-title">{d.x.notFound}</h1>
        <p>{d.errors.offer_unavailable}</p>
        <Link className="btn btn--quiet" href={`${b}/tours`}>{d.catalog.title}</Link>
      </div>
    );
  }
  const { tour, offer } = hit;
  return (
    <>
      <nav className="crumbs" aria-label="breadcrumbs"><Link className="link" href={`${b}/tour/?slug=${tour.slug}`}>{tx(tour.title, locale)}</Link></nav>
      <div className="app-head"><h1 className="app-title">{d.booking.title}</h1></div>
      <BookingForm
        d={d}
        locale={locale}
        resort={tour.resort as ResortSlug}
        base={b}
        tourTitle={tx(tour.title, locale)}
        brand={offer.brand}
        days={offer.days ?? tour.days}
        price={offer.partnerPrice}
        cancellation={tx(offer.cancellation, locale)}
        pointsAvailable={pts.summary.available}
        offerId={offer.id}
        maxSharePct={limits.maxSharePct}
      />
    </>
  );
}
