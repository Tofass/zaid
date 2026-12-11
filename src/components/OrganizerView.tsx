"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import { localeNames, tx, type Locale } from "@/i18n/config";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { fmtDate, fmtDateTime, guests } from "@/lib/format";
import type { OrganizerBooking } from "@/lib/types";
import LoadState from "./LoadState";

/** The organiser's one-time page: the data needed for the pickup and two buttons. No login; the link is the key. */
export default function OrganizerView({ d, locale }: { d: Dict; locale: Locale }) {
  const token = useSearchParams().get("t");
  const path = token ? `/public/organizer/${encodeURIComponent(token)}/` : null;
  const res = useApi<OrganizerBooking>(path, { anonymous: true });
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const o = d.organizer;
  const v = d.voucher;

  if (!token || res.error?.status === 404) return <><h1 className="page-title">{o.title}</h1><p className="notice notice--warn">{o.notFound}</p></>;
  const x = res.data;
  if (!x) return <><h1 className="page-title">{o.title}</h1><LoadState d={d} error={res.error} reload={res.reload} /></>;

  const answer = async (accept: boolean) => {
    if (!accept && !reason.trim()) { setFail(d.auth.errRequired); return; }
    setBusy(true); setFail("");
    try {
      res.set(await api<OrganizerBooking>(path!, { method: "POST", anonymous: true, body: { accept, reason: reason.trim() } }));
    } catch (e) {
      setFail(e instanceof ApiError && !e.offline && e.message ? e.message : d.common.serverDown);
      if (e instanceof ApiError && e.code === "link_closed") res.reload();
    }
    setBusy(false);
  };

  const head = (
    <>
      <h1 className="page-title">{o.title}</h1>
      <p className="lead"><span className="num">{x.number}</span>, {tx(x.tourTitle, locale)}, {fmtDate(x.date)}</p>
    </>
  );
  if (x.state !== "open") {
    return <>{head}<p className={`notice ${x.state === "confirmed" ? "" : "notice--warn"}`} role="status">{x.state === "confirmed" ? o.doneConfirmed : x.state === "declined" ? o.doneDeclined : o.expired}</p></>;
  }
  const lang = x.touristLanguage ?? "";
  return (
    <>
      {head}
      <p>{o.lede}</p>
      <dl className="review-dl">
        <div><dt>{v.date}</dt><dd>{fmtDate(x.date)}</dd></div>
        <div><dt>{v.pickup}</dt><dd>{x.pickupTime}</dd></div>
        <div><dt>{v.guests}</dt><dd>{guests(x.adults ?? 0, x.children ?? 0, x.infants ?? 0)}</dd></div>
        <div><dt>{v.tourist}</dt><dd>{x.leadName}</dd></div>
        <div><dt>{d.booking.phone}</dt><dd><a className="link" href={`tel:${x.phone}`}>{x.phone}</a></dd></div>
        {x.whatsapp && <div><dt>WhatsApp</dt><dd>{x.whatsapp}</dd></div>}
        <div><dt>{v.hotel}</dt><dd>{x.hotel}{x.room ? `, ${x.room}` : ""}</dd></div>
        {x.district && <div><dt>{o.district}</dt><dd>{tx(x.district, locale)}</dd></div>}
        <div><dt>{d.booking.touristLanguage}</dt><dd>{localeNames[lang as Locale] ?? lang.toUpperCase()}</dd></div>
        {x.payment && <div><dt>{v.payment}</dt><dd>{d.payment[x.payment]}</dd></div>}
        {x.requests && <div><dt>{d.booking.requests}</dt><dd>{x.requests}</dd></div>}
      </dl>
      {declining ? (
        <div className="stack-form">
          <div className="field">
            <label htmlFor="o-reason">{o.reason}</label>
            <textarea id="o-reason" className="textarea" value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} aria-describedby="o-fail" />
          </div>
          <div className="actions">
            <button className="btn" type="button" onClick={() => answer(false)} disabled={busy} aria-busy={busy || undefined}>{o.sendDecline}</button>
            <button className="btn btn--quiet" type="button" onClick={() => { setDeclining(false); setFail(""); }} disabled={busy}>{d.common.back}</button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <button className="btn" type="button" onClick={() => answer(true)} disabled={busy} aria-busy={busy || undefined}>{o.confirm}</button>
          <button className="btn btn--quiet" type="button" onClick={() => setDeclining(true)} disabled={busy}>{o.decline}</button>
        </div>
      )}
      <p id="o-fail" className="help help--error" aria-live="polite">{fail}</p>
      {x.expiresAt && <p className="small muted">{o.validUntil} {fmtDateTime(x.expiresAt)}</p>}
    </>
  );
}
