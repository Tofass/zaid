"use client";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { brand } from "@/config/brand";
import { ApiError } from "@/lib/api";
import { createTicket, getTickets } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { fmtDate } from "@/lib/format";
import { errText, Loading, LoadError } from "../Load";

export default function SupportView({ d }: { d: Dict }) {
  const s = d.support;
  const tickets = useLoad(getTickets);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const topics = Object.entries(d.x.topics);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!v.message?.trim()) { setMsg({ ok: false, text: d.auth.errRequired }); return; }
    setBusy(true);
    try {
      await createTicket({ topic: v.topic, message: v.message, booking: v.booking });
      form.reset();
      setMsg({ ok: true, text: d.x.sent });
      tickets.reload();
    } catch (err) {
      setMsg({ ok: false, text: errText(d, err instanceof ApiError ? err.code : "error") });
    }
    setBusy(false);
  };

  return (
    <>
      <div className="app-head">
        <h1 className="app-title">{s.title}</h1>
        <p>{s.lede}</p>
      </div>
      <div className="contact-row">
        {brand.supportWhatsApp && <a className="btn" href={`https://wa.me/${brand.supportWhatsApp}`} target="_blank" rel="noopener noreferrer">{s.whatsapp}</a>}
        {brand.supportTelegram && <a className="btn btn--quiet" href={`https://t.me/${brand.supportTelegram}`} target="_blank" rel="noopener noreferrer">{s.telegram}</a>}
      </div>
      <div className="dash">
        <section className="app-section" aria-labelledby="nt">
          <h2 id="nt">{s.newTicket}</h2>
          <form noValidate onSubmit={onSubmit}>
            <div className="profile-grid">
              <div className="field">
                <label htmlFor="s-sub">{s.subject}</label>
                <select id="s-sub" className="select" name="topic" defaultValue="booking">{topics.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
                <p className="help" />
              </div>
              <div className="field"><label htmlFor="s-bk">{s.booking}</label><input id="s-bk" className="input" name="booking" placeholder="EZ-26-…" /><p className="help" /></div>
            </div>
            <div className="field"><label htmlFor="s-msg">{s.message}</label><textarea id="s-msg" className="textarea" name="message" required /></div>
            <div className="actions" style={{ marginTop: "var(--space-md)" }}>
              <button className="btn" type="submit" disabled={busy}>{s.send}</button>
              <p className={`help ${msg && !msg.ok ? "help--error" : ""}`} aria-live="polite">{msg?.text ?? ""}</p>
            </div>
          </form>
        </section>
        <section className="app-section" aria-labelledby="th">
          <h2 id="th">{s.history}</h2>
          {tickets.error ? <LoadError d={d} error={tickets.error} retry={tickets.reload} /> : !tickets.data ? <Loading d={d} /> : tickets.data.length ? (
            <ul className="notes">
              {tickets.data.map((t) => (
                <li key={t.id}>
                  <time dateTime={t.createdAt}>{fmtDate(t.createdAt.slice(0, 10))}</time>
                  <div>
                    <strong>{(d.x.topics as Record<string, string>)[t.topic] ?? t.topic}</strong>{t.booking ? `, ${t.booking}` : ""} · <span className="muted">{d.x.ticketStatus[t.status]}</span>
                    <p>{t.message}</p>
                    {t.reply && <p><strong>{d.x.reply}:</strong> {t.reply}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <div className="empty"><p>{s.noTickets}</p></div>}
        </section>
      </div>
    </>
  );
}
