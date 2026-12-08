"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { ApiError } from "@/lib/api";
import { confirmReset, requestReset, verifyEmail } from "@/lib/data";
import { errText } from "./Load";

/** Opened from the e-mail: /verify/?token=… */
export function VerifyEmail({ d, locale }: { d: Dict; locale: Locale }) {
  const t = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    verifyEmail(t).then(() => setState({ ok: true, text: d.x.verifyOk }), (e) => setState({ ok: false, text: errText(d, e instanceof ApiError ? e.code : "error") }));
  }, [t, d]);
  return (
    <>
      <h1 className="page-title">{d.x.verifyTitle}</h1>
      <p className={state && !state.ok ? "notice notice--warn" : "lead"} role="status">{state?.text ?? d.common.loading}</p>
      {state && <Link className="btn" href={`/${locale}/app/`}>{d.x.openAccount}</Link>}
    </>
  );
}

/** /reset/ asks for the e-mail; /reset/?token=… sets the new password. */
export function ResetPassword({ d, locale }: { d: Dict; locale: Locale }) {
  const t = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: errText(d, e instanceof ApiError ? (e.fields.password ?? e.code) : "error") }); }
    setBusy(false);
  };
  return (
    <>
      <h1 className="page-title">{d.x.resetTitle}</h1>
      {t ? (
        <form className="stack-form" noValidate onSubmit={(e) => {
          e.preventDefault();
          const pw = String(new FormData(e.currentTarget).get("password") ?? "");
          if (pw.length < 10) { setMsg({ ok: false, text: d.auth.errPassword }); return; }
          run(async () => { const me = await confirmReset(t, pw); router.replace(me.status === "active" ? `/${locale}/app/` : `/${locale}/pending/`); }, d.x.saved);
        }}>
          <div className="field"><label htmlFor="r-pw">{d.x.newPassword}</label><input id="r-pw" name="password" type="password" className="input" autoComplete="new-password" minLength={10} /></div>
          <p className={`help ${msg && !msg.ok ? "help--error" : ""}`} aria-live="polite">{msg?.text ?? ""}</p>
          <button className="btn" type="submit" disabled={busy}>{d.x.setPassword}</button>
        </form>
      ) : (
        <form className="stack-form" noValidate onSubmit={(e) => {
          e.preventDefault();
          const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
          if (!email) { setMsg({ ok: false, text: d.auth.errRequired }); return; }
          run(() => requestReset(email), d.x.resetSent);
        }}>
          <p className="lead">{d.x.resetLede}</p>
          <div className="field"><label htmlFor="r-em">{d.auth.email}</label><input id="r-em" name="email" type="email" className="input" autoComplete="email" /></div>
          <p className={`help ${msg && !msg.ok ? "help--error" : ""}`} aria-live="polite">{msg?.text ?? ""}</p>
          <button className="btn" type="submit" disabled={busy || msg?.ok}>{d.x.resetSend}</button>
        </form>
      )}
    </>
  );
}
