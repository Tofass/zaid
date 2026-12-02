import Link from "next/link";
import { isLocale, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { bookings, getTour } from "@/lib/mock/data";
import { bookingTab, fmtDate, guests, paymentTone, statusTone } from "@/lib/format";

const TABS = ["all", "pending", "confirmed", "completed", "cancelled", "refunded"] as const;

export default async function Bookings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const { tab: rawTab } = await searchParams;
  const tab = (TABS as readonly string[]).includes(rawTab ?? "") ? rawTab! : "all";
  const b = `/${locale}/app`;
  const list = bookings.filter((x) => tab === "all" || bookingTab(x.status, x.payment) === tab).sort((x, y) => y.date.localeCompare(x.date));
  const c = d.bookings;
  return (
    <>
      <div className="app-head"><h1 className="app-title">{c.title}</h1></div>
      <nav className="tabs" aria-label={c.title}>
        {TABS.map((t) => (
          <Link key={t} href={t === "all" ? `${b}/bookings` : `${b}/bookings?tab=${t}`} aria-current={t === tab ? "page" : undefined}>{c.tabs[t]}</Link>
        ))}
      </nav>
      {list.length ? (
        <table className="table table--stack" style={{ marginTop: "var(--space-lg)" }}>
          <thead>
            <tr>
              <th scope="col">{c.colNumber}</th>
              <th scope="col">{c.colTour}</th>
              <th scope="col">{c.colDate}</th>
              <th scope="col">{c.colGuests}</th>
              <th scope="col">{c.colStatus}</th>
              <th scope="col">{c.colPayment}</th>
              <th scope="col" className="num">{c.colTotal}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td data-primary className="num" style={{ textAlign: "left" }}><Link className="tour-link" href={`${b}/bookings/${x.id}`}>{x.number}</Link></td>
                <td data-label={c.colTour}><div>{tx(getTour(x.tourSlug)!.title, locale)}<span className="tour-meta">{x.leadName}, {x.hotel}</span></div></td>
                <td data-label={c.colDate} className="num" style={{ textAlign: "left" }}>{fmtDate(x.date)}</td>
                <td data-label={c.colGuests}>{guests(x.adults, x.children, x.infants)}</td>
                <td data-label={c.colStatus}><span className={`status ${statusTone(x.status)}`}>{d.status[x.status]}</span></td>
                <td data-label={c.colPayment}><span className={`status ${paymentTone(x.payment)}`}>{d.payment[x.payment]}</span></td>
                <td data-label={c.colTotal} className="num">{x.amountDue} {d.common.eur}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty" style={{ marginTop: "var(--space-lg)" }}>
          <p>{c.empty}</p>
          <Link className="btn btn--quiet" href={`${b}/tours`}>{d.app.nav.tours}</Link>
        </div>
      )}
    </>
  );
}
