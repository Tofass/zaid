import { isLocale, locales, localeNames, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { partner, resorts } from "@/lib/mock/data";
import NotConnectedForm from "@/components/NotConnectedForm";

export default async function Profile({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const pr = d.profile;
  const a = d.auth;
  return (
    <>
      <div className="app-head"><h1 className="app-title">{pr.title}</h1></div>
      <NotConnectedForm submit={d.common.save} notice={d.common.notConnected}>
        <section className="app-section" style={{ marginTop: 0 }} aria-labelledby="pp">
          <h2 id="pp">{pr.personal}</h2>
          <div className="profile-grid">
            <div className="field"><label htmlFor="p-fn">{a.firstName}</label><input id="p-fn" className="input" name="firstName" defaultValue={partner.firstName} autoComplete="given-name" /><p className="help" /></div>
            <div className="field"><label htmlFor="p-ln">{a.lastName}</label><input id="p-ln" className="input" name="lastName" defaultValue={partner.lastName} autoComplete="family-name" /><p className="help" /></div>
            <div className="field"><label htmlFor="p-ph">{a.phone}</label><input id="p-ph" className="input" name="phone" type="tel" defaultValue={partner.phone} autoComplete="tel" /><p className="help" /></div>
            <div className="field"><label htmlFor="p-em">{a.email}</label><input id="p-em" className="input" name="email" type="email" defaultValue={partner.email} autoComplete="email" /><p className="help" /></div>
            <div className="field">
              <label htmlFor="p-lang">{a.language}</label>
              <select id="p-lang" className="select" name="language" defaultValue={locale}>{locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}</select>
              <p className="help" />
            </div>
          </div>
        </section>
        <section className="app-section" aria-labelledby="pw">
          <h2 id="pw">{pr.work}</h2>
          <div className="profile-grid">
            <div className="field">
              <label htmlFor="p-reg">{a.region}</label>
              <select id="p-reg" className="select" name="region" defaultValue="kemer">{resorts.map((r) => <option key={r.slug} value={r.slug}>{tx(r.name, locale)}</option>)}</select>
              <p className="help" />
            </div>
            <div className="field"><label htmlFor="p-co">{a.company}</label><input id="p-co" className="input" name="company" defaultValue={partner.company} autoComplete="organization" /><p className="help" /></div>
          </div>
        </section>
        <section className="app-section" aria-labelledby="pn">
          <h2 id="pn">{pr.notifications}</h2>
          <div className="prefs">
            {pr.channels.map((c, i) => (
              <label key={c} className="check"><input type="checkbox" name={`ch${i}`} defaultChecked={i < 3} /><span>{c}</span></label>
            ))}
          </div>
        </section>
      </NotConnectedForm>

      <section className="app-section" aria-labelledby="ps">
        <h2 id="ps">{pr.security}</h2>
        <div className="actions">
          <button className="btn btn--quiet" type="button" disabled aria-disabled="true">{pr.changePassword}</button>
          <button className="btn btn--quiet" type="button" disabled aria-disabled="true">{pr.sessions}</button>
        </div>
      </section>
      <section className="app-section" aria-labelledby="pd">
        <h2 id="pd">{pr.documents}</h2>
        <div className="empty">
          <p>{pr.noDocs}</p>
          <input id="p-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" className="visually-hidden file-input" />
          <label className="btn btn--quiet" htmlFor="p-doc">{pr.upload}</label>
        </div>
      </section>
    </>
  );
}
