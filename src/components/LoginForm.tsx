"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { api, ApiError } from "@/lib/api";
import { isApproved, useAuth } from "@/lib/auth";
import type { User } from "@/lib/types";

export default function LoginForm({ d, locale }: { d: Dict; locale: Locale }) {
  const a = d.auth;
  const router = useRouter();
  const { signIn } = useAuth();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(false);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const login = String(f.get("login") ?? "").trim();
    const password = String(f.get("password") ?? "");
    if (!login || !password) { setErr(true); setMsg(a.errRequired); return; }
    setBusy(true); setErr(false); setMsg("");
    try {
      const r = await api<{ token: string; user: User }>("/auth/login/", { method: "POST", body: { login, password }, anonymous: true, locale });
      signIn(r.token, r.user);
      router.push(isApproved(r.user) ? `/${locale}/app` : `/${locale}/pending`);
    } catch (x) {
      setBusy(false); setErr(true);
      setMsg(x instanceof ApiError && !x.offline && x.message ? x.message : d.common.serverDown);
    }
  };

  return (
    <form className="stack-form" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="l-login">{a.login}</label>
        <input id="l-login" name="login" className="input" autoComplete="username" aria-invalid={err || undefined} aria-describedby="l-msg" />
      </div>
      <div className="field">
        <label htmlFor="l-pass">{a.password}</label>
        <input id="l-pass" name="password" type="password" className="input" autoComplete="current-password" aria-invalid={err || undefined} aria-describedby="l-msg" />
      </div>
      <p id="l-msg" className={`help ${err ? "help--error" : ""}`} aria-live="polite">{msg}</p>
      <button className="btn" type="submit" disabled={busy} aria-busy={busy || undefined}>{busy ? d.common.sending : a.submit}</button>
      <button className="link small link-button" type="button" aria-expanded={hint} aria-controls="l-forgot" onClick={() => setHint((v) => !v)}>{a.forgot}</button>
      <p id="l-forgot" className="small muted" hidden={!hint}>{a.forgotHint}</p>
    </form>
  );
}
