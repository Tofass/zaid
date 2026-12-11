"use client";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { locales, localeNames, tx, type Locale } from "@/i18n/config";
import { resorts } from "@/config/taxonomy";
import { api, ApiError, setToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { User } from "@/lib/types";
import DocumentsBlock from "./DocumentsBlock";

const CHANNELS = ["inapp", "email", "telegram", "whatsapp"];
type Msg = { text: string; bad?: boolean };

export default function ProfileView({ d, locale }: { d: Dict; locale: Locale }) {
  const pr = d.profile;
  const a = d.auth;
  const { user, setUser } = useAuth();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Msg>({ text: "" });
  const [pw, setPw] = useState<Msg>({ text: "" });
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  if (!user) return null;
  const problem = (x: unknown) => (x instanceof ApiError && !x.offline && x.message ? x.message : d.common.serverDown);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    setBusy("save"); setErrors({}); setSaved({ text: "" });
    try {
      setUser(await api<User>("/me/", { method: "PATCH", body: {
        firstName: text("firstName"), lastName: text("lastName"), phone: text("phone"), language: text("language"),
        company: text("company"), region: text("region"), notifyChannels: CHANNELS.filter((c) => f.get(`ch-${c}`)),
      } }));
      setSaved({ text: d.common.saved });
    } catch (x) {
      setErrors(x instanceof ApiError ? x.fields : {});
      setSaved({ text: problem(x), bad: true });
    }
    setBusy("");
  };

  const changePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy("pw"); setPwErrors({}); setPw({ text: "" });
    try {
      const r = await api<{ token: string }>("/me/password/", { method: "POST", body: { current: String(f.get("current") ?? ""), new: String(f.get("new") ?? "") } });
      setToken(r.token);
      form.reset();
      setPw({ text: pr.passwordChanged });
    } catch (x) {
      setPwErrors(x instanceof ApiError ? x.fields : {});
      setPw({ text: x instanceof ApiError && Object.keys(x.fields).length ? "" : problem(x), bad: true });
    }
    setBusy("");
  };

  const endSessions = async () => {
    setBusy("sessions"); setPw({ text: "" });
    try {
      setToken((await api<{ token: string }>("/me/sessions/reset/", { method: "POST" })).token);
      setPw({ text: pr.sessionsDone });
    } catch (x) { setPw({ text: problem(x), bad: true }); }
    setBusy("");
  };

  const field = (name: string, label: string, value: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, help = "") => (
    <div className="field">
      <label htmlFor={`p-${name}`}>{label}</label>
      <input id={`p-${name}`} className="input" name={name} defaultValue={value} aria-invalid={errors[name] ? "true" : undefined} aria-describedby={`p-${name}-h`} {...props} />
      <p id={`p-${name}-h`} className={`help ${errors[name] ? "help--error" : ""}`} aria-live="polite">{errors[name] ?? help}</p>
    </div>
  );

  return (
    <>
      <div className="app-head"><h1 className="app-title">{pr.title}</h1></div>
      <form noValidate onSubmit={save}>
        <section className="app-section" style={{ marginTop: 0 }} aria-labelledby="pp">
          <h2 id="pp">{pr.personal}</h2>
          <div className="profile-grid">
            {field("firstName", a.firstName, user.firstName, { autoComplete: "given-name" })}
            {field("lastName", a.lastName, user.lastName, { autoComplete: "family-name" })}
            {field("phone", a.phone, user.phone, { type: "tel", autoComplete: "tel" })}
            {field("email", a.email, user.email, { type: "email", readOnly: true }, pr.emailLocked)}
            <div className="field">
              <label htmlFor="p-lang">{a.language}</label>
              <select id="p-lang" className="select" name="language" defaultValue={user.language}>{locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}</select>
              <p className="help" />
            </div>
          </div>
        </section>
        <section className="app-section" aria-labelledby="pw">
          <h2 id="pw">{pr.work}</h2>
          <div className="profile-grid">
            <div className="field">
              <label htmlFor="p-reg">{a.region}</label>
              <select id="p-reg" className="select" name="region" defaultValue={user.region}>{resorts.map((r) => <option key={r.slug} value={r.slug}>{tx(r.name, locale)}</option>)}</select>
              <p className="help" />
            </div>
            {field("company", a.company, user.company, { autoComplete: "organization" })}
          </div>
        </section>
        <section className="app-section" aria-labelledby="pn">
          <h2 id="pn">{pr.notifications}</h2>
          <div className="prefs">
            {CHANNELS.map((c, i) => (
              <label key={c} className="check"><input type="checkbox" name={`ch-${c}`} defaultChecked={user.notifyChannels.includes(c)} /><span>{pr.channels[i]}</span></label>
            ))}
          </div>
        </section>
        <div className="actions" style={{ marginTop: "var(--space-md)" }}>
          <button className="btn" type="submit" disabled={busy === "save"} aria-busy={busy === "save" || undefined}>{d.common.save}</button>
          <p className={`help ${saved.bad ? "help--error" : ""}`} aria-live="polite">{saved.text}</p>
        </div>
      </form>

      <section className="app-section" aria-labelledby="ps">
        <h2 id="ps">{pr.security}</h2>
        <form noValidate onSubmit={changePassword}>
          <div className="profile-grid">
            <div className="field">
              <label htmlFor="p-cur">{pr.currentPassword}</label>
              <input id="p-cur" className="input" name="current" type="password" autoComplete="current-password" aria-invalid={pwErrors.current ? "true" : undefined} aria-describedby="p-cur-h" />
              <p id="p-cur-h" className="help help--error" aria-live="polite">{pwErrors.current ?? ""}</p>
            </div>
            <div className="field">
              <label htmlFor="p-new">{pr.newPassword}</label>
              <input id="p-new" className="input" name="new" type="password" autoComplete="new-password" minLength={10} aria-invalid={pwErrors.new ? "true" : undefined} aria-describedby="p-new-h" />
              <p id="p-new-h" className="help help--error" aria-live="polite">{pwErrors.new ?? ""}</p>
            </div>
          </div>
          <div className="actions">
            <button className="btn btn--quiet" type="submit" disabled={busy === "pw"}>{pr.changePassword}</button>
            <button className="btn btn--quiet" type="button" onClick={endSessions} disabled={busy === "sessions"}>{pr.sessions}</button>
            <p className={`help ${pw.bad ? "help--error" : ""}`} aria-live="polite">{pw.text}</p>
          </div>
        </form>
      </section>
      <section className="app-section" aria-labelledby="pd">
        <h2 id="pd">{pr.documents}</h2>
        <DocumentsBlock d={d} />
      </section>
    </>
  );
}
