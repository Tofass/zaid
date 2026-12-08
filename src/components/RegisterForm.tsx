"use client";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import { locales, localeNames, type Locale } from "@/i18n/config";
import { ApiError } from "@/lib/api";
import { register } from "@/lib/data";
import { errText } from "./Load";

const FIELD: Record<string, string> = { first_name: "firstName", last_name: "lastName", phone: "phone", email: "email", password: "password", country: "country", region: "region", profession: "profession", ref: "ref", rules: "rules", company: "company" };

type Errors = Record<string, string>;

/** Partner application: creates the account (status pending) and signs the person in. */
export default function RegisterForm({ d, locale, regions }: { d: Dict; locale: Locale; regions: { slug: string; name: string }[] }) {
  const refCode = (useSearchParams().get("ref") ?? "").slice(0, 32);
  const a = d.auth;
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next: Errors = {};
    for (const k of ["firstName", "lastName", "phone", "email", "password", "country", "region", "profession"]) if (!String(f.get(k) ?? "").trim()) next[k] = a.errRequired;
    const email = String(f.get("email") ?? "");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) next.email = a.errEmail;
    const pw = String(f.get("password") ?? "");
    if (pw && pw.length < 10) next.password = a.errPassword;
    if (!f.get("rules")) next.rules = a.errRules;
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) { formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    setBusy(true);
    setFormError("");
    try {
      await register({
        first_name: f.get("firstName"), last_name: f.get("lastName"), phone: f.get("phone"), email, password: pw,
        country: f.get("country"), region: f.get("region"), company: f.get("company") ?? "", profession: f.get("profession"),
        language: f.get("language") ?? locale, ref: f.get("ref") ?? "", rules: !!f.get("rules"),
      });
      router.push(`/${locale}/pending/`);
    } catch (ex) {
      const err = ex instanceof ApiError ? ex : new ApiError(0, "error");
      const fieldErrors: Errors = {};
      for (const [k, code] of Object.entries(err.fields)) if (FIELD[k]) fieldErrors[FIELD[k]] = errText(d, code);
      setErrors(fieldErrors);
      const firstField = Object.keys(fieldErrors)[0];
      if (firstField) formRef.current?.querySelector<HTMLElement>(`[name="${firstField}"]`)?.focus();
      else setFormError(errText(d, err.code));
      setBusy(false);
    }
  };

  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field">
      <label htmlFor={`r-${name}`}>{label}</label>
      <input id={`r-${name}`} name={name} className="input" aria-invalid={errors[name] ? "true" : undefined} aria-describedby={`r-${name}-h`} {...props} />
      <p id={`r-${name}-h`} className={`help ${errors[name] ? "help--error" : ""}`} aria-live="polite">{errors[name] ?? ""}</p>
    </div>
  );

  return (
    <form ref={formRef} className="form-grid" onSubmit={onSubmit} noValidate>
      {field("firstName", a.firstName, { autoComplete: "given-name" })}
      {field("lastName", a.lastName, { autoComplete: "family-name" })}
      {field("phone", a.phone, { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: "+90 5__ ___ __ __" })}
      {field("email", a.email, { type: "email", autoComplete: "email" })}
      {field("password", a.passwordNew, { type: "password", autoComplete: "new-password", minLength: 10 })}
      {field("country", a.country, { autoComplete: "country-name" })}
      <div className="field">
        <label htmlFor="r-region">{a.region}</label>
        <select id="r-region" name="region" className="select" defaultValue="" aria-invalid={errors.region ? "true" : undefined}>
          <option value="" disabled>…</option>
          {regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
        </select>
        <p className={`help ${errors.region ? "help--error" : ""}`} aria-live="polite">{errors.region ?? ""}</p>
      </div>
      {field("company", a.company, { autoComplete: "organization" })}
      <div className="field">
        <label htmlFor="r-profession">{a.profession}</label>
        <select id="r-profession" name="profession" className="select" defaultValue="" aria-invalid={errors.profession ? "true" : undefined}>
          <option value="" disabled>…</option>
          {a.professions.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <p className={`help ${errors.profession ? "help--error" : ""}`} aria-live="polite">{errors.profession ?? ""}</p>
      </div>
      <div className="field">
        <label htmlFor="r-language">{a.language}</label>
        <select id="r-language" name="language" className="select" defaultValue={locale}>
          {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
        </select>
        <p className="help" />
      </div>
      <div className="field span-2">
        <label htmlFor="r-ref">{a.referral}</label>
        <input id="r-ref" name="ref" className="input" defaultValue={refCode} readOnly={!!refCode} aria-describedby="r-ref-h" />
        <p id="r-ref-h" className="help">{a.referralHint}</p>
      </div>
      <div className="span-2">
        <label className="check">
          <input type="checkbox" name="rules" aria-invalid={errors.rules ? "true" : undefined} aria-describedby="r-rules-h" />
          <span>{a.rules}</span>
        </label>
        <p id="r-rules-h" className={`help ${errors.rules ? "help--error" : ""}`} aria-live="polite">{errors.rules ?? ""}</p>
      </div>
      <div className="span-2 form-actions">
        <button className="btn" type="submit" disabled={busy} aria-busy={busy || undefined}>{a.send}</button>
        <p className="help help--error" aria-live="polite">{formError}</p>
      </div>
    </form>
  );
}
