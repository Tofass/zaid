"use client";
import Link from "next/link";
import { useState } from "react";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";

export default function LoginForm({ d, locale }: { d: Dict; locale: Locale }) {
  const a = d.auth;
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!String(f.get("login") ?? "").trim() || !String(f.get("password") ?? "")) { setErr(true); setMsg(a.errRequired); return; }
    setErr(false);
    setMsg(d.common.notConnected);
  };
  return (
    <form className="stack-form" onSubmit={onSubmit} noValidate data-endpoint="">
      <div className="field">
        <label htmlFor="l-login">{a.login}</label>
        <input id="l-login" name="login" className="input" autoComplete="username" aria-invalid={err || undefined} />
      </div>
      <div className="field">
        <label htmlFor="l-pass">{a.password}</label>
        <input id="l-pass" name="password" type="password" className="input" autoComplete="current-password" aria-invalid={err || undefined} />
      </div>
      <p className={`help ${err ? "help--error" : ""}`} aria-live="polite">{msg}</p>
      <button className="btn" type="submit">{a.submit}</button>
      <Link className="link small" href={`/${locale}/login`}>{a.forgot}</Link>
      <div className="demo-enter">
        <Link className="btn btn--quiet" href={`/${locale}/app`}>{a.demoEnter}</Link>
      </div>
    </form>
  );
}
