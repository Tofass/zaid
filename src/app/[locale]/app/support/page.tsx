import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { brand } from "@/config/brand";
import NotConnectedForm from "@/components/NotConnectedForm";

export default async function Support({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const s = d.support;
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
          <NotConnectedForm submit={s.send} notice={d.common.notConnected}>
            <div className="profile-grid">
              <div className="field"><label htmlFor="s-sub">{s.subject}</label><input id="s-sub" className="input" name="subject" /><p className="help" /></div>
              <div className="field"><label htmlFor="s-bk">{s.booking}</label><input id="s-bk" className="input" name="booking" placeholder="ANT-26-…" /><p className="help" /></div>
            </div>
            <div className="field"><label htmlFor="s-msg">{s.message}</label><textarea id="s-msg" className="textarea" name="message" /></div>
          </NotConnectedForm>
        </section>
        <section className="app-section" aria-labelledby="th">
          <h2 id="th">{s.history}</h2>
          <div className="empty"><p>{s.noTickets}</p></div>
        </section>
      </div>
    </>
  );
}
