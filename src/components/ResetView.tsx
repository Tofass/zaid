"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { api, ApiError } from "@/lib/api";

/** Two steps on one address: ask for the link by e-mail, then (opened from the letter) set the new password. */
export default function ResetView({ d, locale }: { d: Dict; locale: Locale }) {
  const a = d.auth;
  const q = useSearchParams();
  const uid = q.get("uid");
  const token = q.get("token");
  const fromLetter = Boolean(uid && token);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    if (fromLetter ? !password : !email) { setErr(true); setMsg(a.errRequired); return; }
    setBusy(true); setErr(false); setMsg("");
    try {
      if (fromLetter) await api("/auth/password-reset/confirm/", { method: "POST", body: { uid, token, password }, anonymous: true, locale });
      else await api("/auth/password-reset/", { method: "POST", body: { email }, anonymous: true, locale });
      setDone(true);
    } catch (x) {
      setErr(true);
      setMsg(x instanceof ApiError && !x.offline && x.message ? x.message : d.common.serverDown);
    } finally {
      setBusy(false);
    }
  };

  const back = <p><Link className="link" href={`/${locale}/login`}>{a.backToLogin}</Link></p>;
  if (done) return <><h1 className="page-title">{fromLetter ? a.resetNewTitle : a.resetTitle}</h1><p className="notice" role="status">{fromLetter ? a.resetDone : a.resetSent}</p>{back}</>;
  return (
    <>
      <h1 className="page-title">{fromLetter ? a.resetNewTitle : a.resetTitle}</h1>
      {!fromLetter && <p className="muted">{a.resetLede}</p>}
      <form className="stack-form" onSubmit={onSubmit} noValidate>
        {fromLetter ? (
          <div className="field">
            <label htmlFor="r-pass">{a.passwordNew}</label>
            <input id="r-pass" name="password" type="password" className="input" autoComplete="new-password" aria-invalid={err || undefined} aria-describedby="r-msg" />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="r-email">{a.email}</label>
            <input id="r-email" name="email" type="email" className="input" autoComplete="email" aria-invalid={err || undefined} aria-describedby="r-msg" />
          </div>
        )}
        <p id="r-msg" className={`help ${err ? "help--error" : ""}`} aria-live="polite">{msg}</p>
        <button className="btn" type="submit" disabled={busy} aria-busy={busy || undefined}>{busy ? d.common.sending : fromLetter ? a.resetSave : a.resetSend}</button>
      </form>
      {back}
    </>
  );
}
