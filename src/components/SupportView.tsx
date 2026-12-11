"use client";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { brand } from "@/config/brand";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { fmtDate } from "@/lib/format";
import type { Ticket } from "@/lib/types";
import LoadState from "./LoadState";

export default function SupportView({ d }: { d: Dict }) {
  const s = d.support;
  const list = useApi<Ticket[]>("/support/tickets/");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const [busy, setBusy] = useState(false);
  const tone = (st: Ticket["status"]) => (st === "answered" ? "status--ok" : st === "open" ? "status--wait" : "");

  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const need: Record<string, string> = {};
    for (const k of ["subject", "message"]) if (!text(k)) need[k] = d.auth.errRequired;
    setErrors(need); setMsg({ text: "" });
    if (Object.keys(need).length) { form.querySelector<HTMLElement>(`[name="${Object.keys(need)[0]}"]`)?.focus(); return; }
    setBusy(true);
    try {
      const t = await api<Ticket>("/support/tickets/", { method: "POST", body: { subject: text("subject"), booking: text("booking"), message: text("message") } });
      list.set([t, ...(list.data ?? [])]);
      form.reset();
      setMsg({ text: s.sent });
    } catch (x) {
      setErrors(x instanceof ApiError ? x.fields : {});
      setMsg({ text: x instanceof ApiError && !x.offline && x.message ? x.message : d.common.serverDown, bad: true });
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
        {brand.supportWhatsApp ? <a className="btn" href={`https://wa.me/${brand.supportWhatsApp}`} target="_blank" rel="noopener noreferrer">{s.whatsapp}</a> : <span>WhatsApp: <span className="fill">{s.contactFill}</span></span>}
        {brand.supportTelegram ? <a className="btn btn--quiet" href={`https://t.me/${brand.supportTelegram}`} target="_blank" rel="noopener noreferrer">{s.telegram}</a> : <span>Telegram: <span className="fill">{s.contactFill}</span></span>}
      </div>
      <div className="dash">
        <section className="app-section" aria-labelledby="nt">
          <h2 id="nt">{s.newTicket}</h2>
          <form noValidate onSubmit={send}>
            <div className="profile-grid">
              <div className="field">
                <label htmlFor="s-sub">{s.subject}</label>
                <input id="s-sub" className="input" name="subject" maxLength={160} aria-invalid={errors.subject ? "true" : undefined} aria-describedby="s-sub-h" />
                <p id="s-sub-h" className="help help--error" aria-live="polite">{errors.subject ?? ""}</p>
              </div>
              <div className="field"><label htmlFor="s-bk">{s.booking}</label><input id="s-bk" className="input" name="booking" maxLength={20} placeholder="ANT-26-…" /><p className="help" /></div>
            </div>
            <div className="field">
              <label htmlFor="s-msg">{s.message}</label>
              <textarea id="s-msg" className="textarea" name="message" maxLength={5000} aria-invalid={errors.message ? "true" : undefined} aria-describedby="s-msg-h" />
              <p id="s-msg-h" className="help help--error" aria-live="polite">{errors.message ?? ""}</p>
            </div>
            <div className="actions" style={{ marginTop: "var(--space-md)" }}>
              <button className="btn" type="submit" disabled={busy} aria-busy={busy || undefined}>{busy ? d.common.sending : s.send}</button>
              <p className={`help ${msg.bad ? "help--error" : ""}`} aria-live="polite">{msg.text}</p>
            </div>
          </form>
        </section>
        <section className="app-section" aria-labelledby="th">
          <h2 id="th">{s.history}</h2>
          {!list.data ? <LoadState d={d} error={list.error} reload={list.reload} /> : list.data.length ? (
            <ul className="notes ticket-list">
              {list.data.map((t) => (
                <li key={t.id}>
                  <time dateTime={t.createdAt}>{fmtDate(t.createdAt)}</time>
                  <strong>{t.subject}</strong> <span className={`status ${tone(t.status)}`}>{s.statuses[t.status]}</span>
                  <p>{t.message}</p>
                  {t.answer && <p><strong>{s.answer}:</strong> {t.answer}</p>}
                </li>
              ))}
            </ul>
          ) : <div className="empty"><p>{s.noTickets}</p></div>}
        </section>
      </div>
    </>
  );
}
