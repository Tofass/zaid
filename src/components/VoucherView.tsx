"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import Logo from "./Logo";
import { brand } from "@/config/brand";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { fmtDate, guests, paymentTone, siteUrl, statusTone } from "@/lib/format";
import type { Booking } from "@/lib/types";
import LoadState from "./LoadState";
import Qr from "./Qr";
import VoucherActions from "./VoucherActions";

/** One booking. The voucher (QR, PDF, sharing) appears once the seat is confirmed; before that the page shows the booking and its status. */
export default function VoucherView({ d, locale }: { d: Dict; locale: Locale }) {
  const id = useSearchParams().get("id");
  const res = useApi<Booking>(id ? `/bookings/${encodeURIComponent(id)}/` : null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const [checkUrl, setCheckUrl] = useState("");
  const v = d.voucher;
  const x = res.data;
  const token = x?.voucherToken;
  useEffect(() => { if (token) setCheckUrl(siteUrl(`/${locale}/v/?t=${token}`)); }, [token, locale]);

  if (!id || (res.error && res.error.status === 404)) {
    return <div className="empty"><h1 className="empty-title">{d.bookings.empty}</h1><Link className="btn btn--quiet" href={`/${locale}/app/bookings`}>{d.bookings.title}</Link></div>;
  }
  if (!x) return <LoadState d={d} error={res.error} reload={res.reload} />;

  const title = tx(x.tourTitle, locale);
  const share = `${v.title} ${x.number}\n${title}\n${v.date}: ${fmtDate(x.date)}, ${v.pickup}: ${x.pickupTime}\n${v.hotel}: ${x.hotel}${checkUrl ? `\n${checkUrl}` : ""}`;
  const support = brand.supportWhatsApp;
  const closed = x.status === "cancelled_by_partner" || x.status === "cancelled_by_organizer" || x.status === "no_show";

  const cancel = async () => {
    setBusy(true); setFail("");
    try {
      res.set(await api<Booking>(`/bookings/${x.id}/cancel/`, { method: "POST" }));
      setAsking(false);
    } catch (e) {
      setFail(e instanceof ApiError && !e.offline && e.message ? e.message : d.common.serverDown);
    }
    setBusy(false);
  };

  return (
    <div className="voucher-page">
      <nav className="crumbs no-print" aria-label="breadcrumbs"><Link className="link" href={`/${locale}/app/bookings`}>{d.bookings.title}</Link> / {x.number}</nav>
      <div className="app-head no-print">
        <h1 className="app-title">{v.title}</h1>
        <span className={`status ${statusTone(x.status)}`}>{d.status[x.status]}</span>
      </div>
      {!token && <p className={`notice no-print page-note ${closed ? "notice--warn" : ""}`}>{closed ? v.closed : v.notYet}</p>}

      <article className="v-card" aria-label={`${v.title} ${x.number}`}>
        <div className="v-top">
          <strong><Logo /></strong>
          <span className="num">{v.number}: {x.number}</span>
        </div>
        <h2 className="v-title">{title}</h2>
        <dl className="v-grid">
          <div><dt>{v.date}</dt><dd>{fmtDate(x.date)}</dd></div>
          <div><dt>{v.pickup}</dt><dd>{x.pickupTime}</dd></div>
          <div><dt>{v.hotel}</dt><dd>{x.hotel}{x.room ? `, ${x.room}` : ""}</dd></div>
          <div><dt>{v.tourist}</dt><dd>{x.leadName}</dd></div>
          <div><dt>{d.common.adults}</dt><dd>{x.adults}</dd></div>
          <div><dt>{d.common.children}</dt><dd>{x.children}</dd></div>
          <div><dt>{d.common.infants}</dt><dd>{x.infants}</dd></div>
          <div><dt>{v.payment}</dt><dd><span className={`status ${paymentTone(x.payment)}`}>{d.payment[x.payment]}</span></dd></div>
          <div><dt>{d.tour.offerBrand}</dt><dd>{x.brand}</dd></div>
        </dl>
        <div className="v-foot">
          <div style={{ display: "grid", gap: "var(--space-sm)" }}>
            <p><strong>{v.bring}:</strong> {x.bring.map((b) => tx(b, locale)).join(", ")}</p>
            {token && <p>{v.note}</p>}
            <p>{v.support}: {support ? `+${support}` : <span className="fill">{d.support.contactFill}</span>}</p>
            <p className="muted">{v.guests}: {guests(x.adults, x.children, x.infants)}, {d.booking.total}: {x.amountDue} {d.common.eur}{x.pointsUsed ? `, ${d.booking.pointsUsed}: ${x.pointsUsed}` : ""}</p>
          </div>
          {token && checkUrl && <Qr className="v-qr" label={`QR ${x.number}`} value={checkUrl} />}
        </div>
      </article>

      <div className="no-print" style={{ marginTop: "var(--space-xl)", display: "grid", gap: "var(--space-lg)" }}>
        {token && <VoucherActions d={d} shareText={share} phone={x.whatsapp || x.phone} />}
        <p className="small muted">{v.cancellation}: {tx(x.cancellation, locale)}</p>
        {x.canCancel && (
          <div className="actions">
            {asking ? (
              <>
                <span>{v.cancelAsk}</span>
                <button className="btn" type="button" onClick={cancel} disabled={busy} aria-busy={busy || undefined}>{v.cancelYes}</button>
                <button className="btn btn--quiet" type="button" onClick={() => setAsking(false)} disabled={busy}>{d.common.back}</button>
              </>
            ) : (
              <button className="btn btn--quiet" type="button" onClick={() => setAsking(true)}>{v.cancelBooking}</button>
            )}
            <p className="help help--error" aria-live="polite">{fail}</p>
          </div>
        )}
      </div>
    </div>
  );
}
