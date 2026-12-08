"use client";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { locales, localeNames, tx, type Locale } from "@/i18n/config";
import { resorts } from "@/config/catalog";
import { ApiError } from "@/lib/api";
import { updateMe } from "@/lib/data";
import { useMe } from "../Session";
import { errText } from "../Load";

type Msg = { ok: boolean; text: string; fields: Record<string, string> };

function useSave(d: Dict, reload: () => void) {
  const [msg, setMsg] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (body: Record<string, unknown>, form?: HTMLFormElement) => {
    setBusy(true);
    try {
      await updateMe(body);
      setMsg({ ok: true, text: d.x.saved, fields: {} });
      form?.reset();
      reload();
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, "error");
      const fields = Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, errText(d, v)]));
      setMsg({ ok: false, text: errText(d, err.code), fields });
    }
    setBusy(false);
  };
  return { msg, busy, save };
}

export default function ProfileView({ d, locale }: { d: Dict; locale: Locale }) {
  const { me, reload } = useMe();
  const pr = d.profile;
  const a = d.auth;
  const main = useSave(d, reload);
  const pass = useSave(d, () => undefined);
  const f = (name: string, m: Msg | null) => <p className={`help ${m?.fields[name] ? "help--error" : ""}`} aria-live="polite">{m?.fields[name] ?? ""}</p>;

  return (
    <>
      <div className="app-head"><h1 className="app-title">{pr.title}</h1></div>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        main.save({ first_name: v.firstName, last_name: v.lastName, phone: v.phone, language: v.language, region: v.region, company: v.company, country: v.country });
      }}>
        <section className="app-section" style={{ marginTop: 0 }} aria-labelledby="pp">
          <h2 id="pp">{pr.personal}</h2>
          <div className="profile-grid">
            <div className="field"><label htmlFor="p-fn">{a.firstName}</label><input id="p-fn" className="input" name="firstName" defaultValue={me.firstName} autoComplete="given-name" required />{f("first_name", main.msg)}</div>
            <div className="field"><label htmlFor="p-ln">{a.lastName}</label><input id="p-ln" className="input" name="lastName" defaultValue={me.lastName} autoComplete="family-name" required />{f("last_name", main.msg)}</div>
            <div className="field"><label htmlFor="p-ph">{a.phone}</label><input id="p-ph" className="input" name="phone" type="tel" defaultValue={me.phone} autoComplete="tel" />{f("phone", main.msg)}</div>
            <div className="field"><label htmlFor="p-em">{a.email}</label><input id="p-em" className="input" type="email" value={me.email} readOnly aria-readonly="true" /><p className="help" /></div>
            <div className="field"><label htmlFor="p-co2">{a.country}</label><input id="p-co2" className="input" name="country" defaultValue={me.country} autoComplete="country-name" />{f("country", main.msg)}</div>
            <div className="field">
              <label htmlFor="p-lang">{a.language}</label>
              <select id="p-lang" className="select" name="language" defaultValue={me.language || locale}>{locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}</select>
              <p className="help" />
            </div>
          </div>
        </section>
        <section className="app-section" aria-labelledby="pw">
          <h2 id="pw">{pr.work}</h2>
          <div className="profile-grid">
            <div className="field">
              <label htmlFor="p-reg">{a.region}</label>
              <select id="p-reg" className="select" name="region" defaultValue={me.partner?.region ?? ""}>{resorts.map((r) => <option key={r.slug} value={r.slug}>{tx(r.name, locale)}</option>)}</select>
              <p className="help" />
            </div>
            <div className="field"><label htmlFor="p-co">{a.company}</label><input id="p-co" className="input" name="company" defaultValue={me.partner?.company ?? ""} autoComplete="organization" />{f("company", main.msg)}</div>
          </div>
        </section>
        <div className="actions" style={{ marginTop: "var(--space-md)" }}>
          <button className="btn" type="submit" disabled={main.busy}>{d.common.save}</button>
          <p className={`help ${main.msg && !main.msg.ok ? "help--error" : ""}`} aria-live="polite">{main.msg?.text ?? ""}</p>
        </div>
      </form>

      <section className="app-section" aria-labelledby="ps">
        <h2 id="ps">{pr.changePassword}</h2>
        <form noValidate onSubmit={(e) => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          pass.save({ current_password: v.current, new_password: v.next }, e.currentTarget);
        }}>
          <div className="profile-grid">
            <div className="field"><label htmlFor="p-cur">{d.x.currentPassword}</label><input id="p-cur" className="input" name="current" type="password" autoComplete="current-password" required />{f("current_password", pass.msg)}</div>
            <div className="field"><label htmlFor="p-new">{d.x.newPassword}</label><input id="p-new" className="input" name="next" type="password" autoComplete="new-password" minLength={10} required />{f("new_password", pass.msg)}</div>
          </div>
          <div className="actions">
            <button className="btn btn--quiet" type="submit" disabled={pass.busy}>{d.x.setPassword}</button>
            <p className={`help ${pass.msg && !pass.msg.ok ? "help--error" : ""}`} aria-live="polite">{pass.msg?.text ?? ""}</p>
          </div>
          <p className="small muted">{d.x.sessionsNote}</p>
        </form>
      </section>
    </>
  );
}
