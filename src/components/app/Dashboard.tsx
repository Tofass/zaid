"use client";
import Link from "next/link";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { getBookings, getPoints, getTours } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { fmtDate, guests, statusTone } from "@/lib/format";
import { useMe } from "../Session";
import { Loading, LoadError } from "../Load";

const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });

export default function Dashboard({ d, locale }: { d: Dict; locale: Locale }) {
  const { me } = useMe();
  const b = `/${locale}/app`;
  const data = useLoad(() => Promise.all([getBookings(), getPoints(), getTours(true)]));
  if (data.error) return <LoadError d={d} error={data.error} retry={data.reload} />;
  if (!data.data) return <Loading d={d} />;
  const [bookings, pts, tours] = data.data;
  const title = (slug: string) => { const t = tours.find((x) => x.slug === slug); return t ? tx(t.title, locale) : slug; };
  const now = today();
  const month = now.slice(0, 7);
  const upcoming = bookings.filter((x) => x.date >= now && ["confirmed", "modified", "pending_confirmation"].includes(x.status)).sort((x, y) => x.date.localeCompare(y.date));
  const recent = [...bookings].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 5);

  return (
    <>
      <div className="app-head">
        <h1 className="app-title">{d.app.greeting}, {me.firstName}</h1>
        <Link className="btn" href={`${b}/tours`}>{d.catalog.book}</Link>
      </div>

      <dl className="stats">
        <div><dt>{d.app.stats.active}</dt><dd>{upcoming.length}</dd></div>
        <div><dt>{d.app.stats.pending}</dt><dd>{bookings.filter((x) => x.status === "pending_confirmation").length}</dd></div>
        <div><dt>{d.app.stats.points}</dt><dd>{pts.summary.available}</dd></div>
        <div><dt>{d.app.stats.completedMonth}</dt><dd>{bookings.filter((x) => x.status === "completed" && x.date.startsWith(month)).length}</dd></div>
      </dl>

      <div className="dash">
        <section className="app-section" aria-labelledby="up-title">
          <div className="app-section__head">
            <h2 id="up-title">{d.app.upcoming}</h2>
            <Link className="link small" href={`${b}/bookings`}>{d.app.allBookings}</Link>
          </div>
          {upcoming.length ? (
            <ul className="queue">
              {upcoming.map((x) => (
                <li key={x.id}>
                  <time dateTime={x.date}>{fmtDate(x.date)}<small>{x.pickupTime}</small></time>
                  <div>
                    <Link className="tour-link" href={`${b}/booking/?id=${x.id}`}>{title(x.tourSlug)}</Link>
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
          {recent.length ? (
            <ul className="notes">
              {recent.map((x) => <li key={x.id}><time dateTime={x.createdAt}>{fmtDate(x.createdAt.slice(0, 10))}</time><Link className="link" href={`${b}/booking/?id=${x.id}`}>{x.number}</Link>: {d.status[x.status]}</li>)}
            </ul>
          ) : <p className="muted">{d.x.noNotes}</p>}
        </section>
      </div>
    </>
  );
}
