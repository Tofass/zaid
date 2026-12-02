import Link from "next/link";
import { isLocale, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { bookings, getTour, partner, pointsLedger, pointsSummary } from "@/lib/mock/data";
import { fmtDate, guests, statusTone } from "@/lib/format";

const TODAY = "2026-12-02";

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const b = `/${locale}/app`;
  const upcoming = bookings.filter((x) => x.date >= TODAY && (x.status === "confirmed" || x.status === "pending_confirmation")).sort((x, y) => x.date.localeCompare(y.date));
  const pts = pointsSummary(pointsLedger);
  const notes = [
    { at: "2026-12-02", text: `${d.status.confirmed}: ANT-26-004830` },
    { at: "2026-12-01", text: `${d.status.pending_confirmation}: ANT-26-004822` },
    { at: "2026-11-30", text: `${d.points.statuses.pending}: +12 Points` },
  ];

  return (
    <>
      <div className="app-head">
        <h1 className="app-title">{d.app.greeting}, {partner.firstName}</h1>
        <Link className="btn" href={`${b}/tours`}>{d.catalog.book}</Link>
      </div>

      <dl className="stats">
        <div><dt>{d.app.stats.active}</dt><dd>{upcoming.length}</dd></div>
        <div><dt>{d.app.stats.pending}</dt><dd>{bookings.filter((x) => x.status === "pending_confirmation").length}</dd></div>
        <div><dt>{d.app.stats.points}</dt><dd>{pts.available}</dd></div>
        <div><dt>{d.app.stats.completedMonth}</dt><dd>{bookings.filter((x) => x.status === "completed" && x.date.startsWith("2026-11")).length}</dd></div>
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
                    <Link className="tour-link" href={`${b}/bookings/${x.id}`}>{tx(getTour(x.tourSlug)!.title, locale)}</Link>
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
          <ul className="notes">
            {notes.map((n) => <li key={n.text}><time dateTime={n.at}>{fmtDate(n.at)}</time>{n.text}</li>)}
          </ul>
        </section>
      </div>
    </>
  );
}
