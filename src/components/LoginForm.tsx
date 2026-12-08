"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { ApiError, live } from "@/lib/api";
import { login } from "@/lib/data";
import { errText } from "./Load";

export default function LoginForm({ d, locale }: { d: Dict; locale: Locale }) {
  const a = d.auth;
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "";
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const user = String(f.get("login") ?? "").trim();
    const password = String(f.get("password") ?? "");
    if (!user || !password) { setErr(true); setMsg(a.errRequired); return; }
    setErr(false);
    setBusy(true);
    try {
      const me = await login(user, password);
      // Only same-site paths are followed after login.
      const safeNext = next.startsWith(`/${locale}/app`) ? next : `/${locale}/app/`;
      router.replace(me.status === "active" ? safeNext : `/${locale}/pending/`);
    } catch (ex) {
      setErr(true);
      setMsg(errText(d, ex instanceof ApiError ? ex.code : "error"));
      setBusy(false);
    }
  };
  return (
    <form className="stack-form" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label htmlFor="l-login">{a.login}</label>
        <input id="l-login" name="login" className="input" autoComplete="username" aria-invalid={err || undefined} />
      </div>
      <div className="field">
        <label htmlFor="l-pass">{a.password}</label>
        <input id="l-pass" name="password" type="password" className="input" autoComplete="current-password" aria-invalid={err || undefined} />
      </div>
      <p className={`help ${err ? "help--error" : ""}`} aria-live="polite">{msg}</p>
      <button className="btn" type="submit" disabled={busy} aria-busy={busy || undefined}>{a.submit}</button>
      <Link className="link small" href={`/${locale}/reset/`}>{a.forgot}</Link>
      {!live && (
        <div className="demo-enter">
          <Link className="btn btn--quiet" href={`/${locale}/app`}>{a.demoEnter}</Link>
        </div>
      )}
    </form>
  );
}
