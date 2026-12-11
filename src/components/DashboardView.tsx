"use client";
import Link from "next/link";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/useApi";
import { fmtDate, guests, isoDate, statusTone } from "@/lib/format";
import type { Booking, BookingStatus, FeedItem, PaymentStatus, PointsData, PointsStatus } from "@/lib/types";
import LoadState from "./LoadState";

export default function DashboardView({ d, locale }: { d: Dict; locale: Locale }) {
  const { user } = useAuth();
  const all = useApi<Booking[]>("/bookings/");
  const pts = useApi<PointsData>("/points/");
  const feed = useApi<FeedItem[]>("/feed/");
  const b = `/${locale}/app`;
  const today = isoDate(new Date());
  const list = all.data ?? [];
  const live = (x: Booking) => x.status === "confirmed" || x.status === "modified" || x.status === "pending_confirmation";
  const upcoming = list.filter((x) => x.date >= today && live(x)).sort((x, y) => x.date.localeCompare(y.date));
  const note = (n: FeedItem) =>
    n.kind === "points" ? `${d.points.statuses[n.value as PointsStatus] ?? n.value}: ${n.amount! > 0 ? "+" : "−"}${Math.abs(n.amount ?? 0)} Points${n.number ? `, ${n.number}` : ""}`
    : n.kind === "payment" ? `${d.payment[n.value as PaymentStatus] ?? n.value}: ${n.number}`
    : `${d.status[n.value as BookingStatus] ?? n.value}: ${n.number}`;

  return (
    <>
      <div className="app-head">
        <h1 className="app-title">{d.app.greeting}, {user?.firstName}</h1>
        <Link className="btn" href={`${b}/tours`}>{d.catalog.book}</Link>
      </div>

      <dl className="stats">
        <div><dt>{d.app.stats.active}</dt><dd>{all.data ? upcoming.length : "…"}</dd></div>
        <div><dt>{d.app.stats.pending}</dt><dd>{all.data ? list.filter((x) => x.status === "pending_confirmation").length : "…"}</dd></div>
        <div><dt>{d.app.stats.points}</dt><dd>{pts.data ? pts.data.summary.available : "…"}</dd></div>
        <div><dt>{d.app.stats.completedMonth}</dt><dd>{all.data ? list.filter((x) => x.status === "completed" && x.date.startsWith(today.slice(0, 7))).length : "…"}</dd></div>
      </dl>

      <div className="dash">
        <section className="app-section" aria-labelledby="up-title">
          <div className="app-section__head">
            <h2 id="up-title">{d.app.upcoming}</h2>
            <Link className="link small" href={`${b}/bookings`}>{d.app.allBookings}</Link>
          </div>
          {!all.data ? <LoadState d={d} error={all.error} reload={all.reload} /> : upcoming.length ? (
            <ul className="queue">
              {upcoming.map((x) => (
                <li key={x.id}>
                  <time dateTime={x.date}>{fmtDate(x.date)}<small>{x.pickupTime}</small></time>
                  <div>
                    <Link className="tour-link" href={`${b}/bookings/view?id=${x.id}`}>{tx(x.tourTitle, locale)}</Link>
                    <small>{x.number}, {x.leadName}, {guests(x.adults, x.children, x.infants)}, {x.hotel}</small>
                  </div>
                  <span className={`status ${statusTone(x.status)}`}>{d.status[x.status]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty"><p>{d.app.noUpcoming}</p><Link className="btn btn--quiet" href={`${b}/tours`}>{d.app.nav.tours}</Link></div>
          )}
        </section>
        <section className="app-section" aria-labelledby="n-title">
          <h2 id="n-title">{d.app.notifications}</h2>
          {feed.data?.length ? (
            <ul className="notes">
              {feed.data.map((n, i) => <li key={`${n.at}-${i}`}><time dateTime={n.at}>{fmtDate(n.at.slice(0, 10))}</time>{note(n)}</li>)}
            </ul>
          ) : feed.data ? <p className="muted">{d.app.noEvents}</p> : <LoadState d={d} error={feed.error} reload={feed.reload} />}
        </section>
      </div>
    </>
  );
}
