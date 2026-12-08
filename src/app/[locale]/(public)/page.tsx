import { brand } from "@/config/brand";
import Link from "next/link";
import QRCode from "qrcode";
import { isLocale, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { categories, departures, getTour, pointsLedger, resorts } from "@/lib/mock/data";
import { BASE } from "@/lib/base";
import { hasHotelList } from "@/lib/geo";
import s from "./landing.module.css";

export default async function Landing({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const p = `/${locale}`;
  const qr = await QRCode.toString(`https://${brand.domain}/v/ANT-26-004821`, { type: "svg", margin: 0 });
  const seatLabel = { ok: d.hero.seatsOk, few: d.hero.seatsFew, none: d.hero.seatsNone };

  return (
    <main id="main">
      {/* Hero: Counter posture. The search is the action; the board is the visual. */}
      <section className={s.hero} aria-labelledby="hero-title">
        <div className={`container ${s.heroHead}`}>
          <h1 id="hero-title">{d.hero.title}</h1>
          <p className="lead">{d.hero.lede}</p>
        </div>

        <form className={`container ${s.search}`} action={`${BASE}${p}/tours/`} method="get">
          <fieldset className={s.cats}>
            <legend className="visually-hidden">{d.hero.tabsLabel}</legend>
            <input type="radio" name="cat" id="cat-all" value="" defaultChecked />
            <label htmlFor="cat-all">{d.hero.all}</label>
            {categories.map((c) => (
              <span key={c.slug} className={s.cat}>
                <input type="radio" name="cat" id={`cat-${c.slug}`} value={c.slug} />
                <label htmlFor={`cat-${c.slug}`}>{tx(c.name, locale)}</label>
              </span>
            ))}
          </fieldset>
          <div className={s.bar}>
            <div className={s.cell}>
              <label htmlFor="q-resort">{d.hero.resort}</label>
              <select id="q-resort" name="resort" defaultValue="">
                <option value="">{d.hero.anyResort}</option>
                {resorts.map((r) => <option key={r.slug} value={r.slug}>{tx(r.name, locale)}</option>)}
              </select>
            </div>
            <div className={s.cell}>
              <label htmlFor="q-date">{d.hero.date}</label>
              <input id="q-date" name="date" type="date" min="2026-12-02" />
            </div>
            <div className={s.cell}>
              <label htmlFor="q-guests">{d.hero.guests}</label>
              <input id="q-guests" name="guests" type="number" min={1} max={40} defaultValue={2} inputMode="numeric" />
            </div>
            <button className={`btn ${s.go}`} type="submit">{d.hero.search}</button>
          </div>
        </form>

        <figure className={`container ${s.boardWrap}`}>
          <div className={s.board}>
            <p className={s.boardHead}>
              <span>{d.hero.board}</span>
              <time dateTime="2026-12-03">03.12.2026</time>
            </p>
            <table className={s.boardTable}>
              <thead>
                <tr>
                  <th scope="col">{d.hero.colTime}</th>
                  <th scope="col">{d.hero.colTour}</th>
                  <th scope="col" className={s.hideSm}>{d.hero.colResort}</th>
                  <th scope="col" className={s.hideSm}>{d.hero.colLang}</th>
                  <th scope="col" className={s.right}>{d.hero.colSeats}</th>
                </tr>
              </thead>
              <tbody>
                {departures.slice(0, 4).map((row) => {
                  const t = getTour(row.tour)!;
                  const r = resorts.find((x) => x.slug === t.resort)!;
                  return (
                    <tr key={row.tour}>
                      <td className={s.time}>{row.time}</td>
                      <td><Link href={`${p}/tours/${t.slug}`}>{tx(t.title, locale)}</Link></td>
                      <td className={s.hideSm}>{tx(r.name, locale)}</td>
                      <td className={s.hideSm}>{t.languages.join(" ")}</td>
                      <td className={`${s.right} ${s[`seats_${row.seats}`]}`}>{seatLabel[row.seats]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <figcaption className={s.caption}>{d.hero.boardCaption}</figcaption>
        </figure>
      </section>

      {/* Resorts: an index of the five places the catalogue covers */}
      <section className={`container ${s.section}`} aria-labelledby="resorts-title">
        <div className={s.split}>
          <h2 id="resorts-title">{d.resorts.title}</h2>
          <p className="lead">{d.resorts.lede}</p>
        </div>
        <ol className={s.resorts}>
          {resorts.map((r, i) => (
            <li key={r.slug}>
              <Link href={hasHotelList(r.slug) ? `${p}/resorts/${r.slug}` : `${p}/tours?resort=${r.slug}`} className={s.resort}>
                <span className={s.resortNo}>{String(i + 1).padStart(2, "0")}</span>
                <span className={s.resortName}>{tx(r.name, locale)}</span>
                <span className={s.resortKnown}>{tx(r.known, locale)}</span>
                <span className={s.resortGo}>{hasHotelList(r.slug) ? d.resorts.openDistricts : d.resorts.open}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* How booking works, beside the voucher it ends with */}
      <section id="how" className={`container ${s.section} ${s.how}`} aria-labelledby="how-title">
        <div>
          <h2 id="how-title">{d.how.title}</h2>
          <ol className={s.steps}>
            {d.how.steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
        <figure className={s.voucherFig}>
          <div className={s.voucher}>
            <div className={s.vTop}>
              <span className={s.vBrand}>{d.voucher.title}</span>
              <span className={s.vNo}>ANT-26-004821</span>
            </div>
            <p className={s.vTour}>{tx(getTour("koprulu-rafting")!.title, locale)}</p>
            <dl className={s.vGrid}>
              <div><dt>{d.voucher.date}</dt><dd>05.12.2026</dd></div>
              <div><dt>{d.voucher.pickup}</dt><dd>08:20</dd></div>
              <div><dt>{d.voucher.hotel}</dt><dd>Example Resort Kemer</dd></div>
              <div><dt>{d.voucher.guests}</dt><dd>2 + 1</dd></div>
              <div><dt>{d.voucher.tourist}</dt><dd>Ivan Example</dd></div>
              <div><dt>{d.voucher.payment}</dt><dd>{d.payment.pay_on_tour}</dd></div>
            </dl>
            <div className={s.vFoot}>
              <p>{d.voucher.note}</p>
              <span className={s.qr} role="img" aria-label="QR" dangerouslySetInnerHTML={{ __html: qr }} />
            </div>
          </div>
          <figcaption className={s.caption}>{d.how.voucherCaption}</figcaption>
        </figure>
      </section>

      {/* Points, shown as the ledger it is */}
      <section id="points" className={s.fieldBand} aria-labelledby="points-title">
        <div className={`container ${s.pointsGrid}`}>
          <div>
            <h2 id="points-title">{d.pointsSection.title}</h2>
            <p className={s.fieldLead}>{d.pointsSection.lede}</p>
            <ul className={s.rules}>
              {d.pointsSection.rules.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <p className={s.rate}>{d.pointsSection.rateLabel}: <span className={s.fieldFill}>{d.pointsSection.rateFill}</span></p>
          </div>
          <figure className={s.ledgerFig}>
            <table className={s.ledger}>
              <thead>
                <tr><th scope="col">{d.points.colDate}</th><th scope="col">{d.points.colType}</th><th scope="col" className={s.right}>{d.points.colAmount}</th></tr>
              </thead>
              <tbody>
                {pointsLedger.slice(0, 5).map((t) => (
                  <tr key={t.id}>
                    <td>{t.date.split("-").reverse().join(".")}</td>
                    <td>{d.points.types[t.type]}<span className={s.ledgerSub}>{d.points.statuses[t.status]}</span></td>
                    <td className={`${s.right} ${t.amount < 0 ? s.minus : ""}`}>{t.amount > 0 ? `+${t.amount}` : `−${Math.abs(t.amount)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <figcaption className={s.fieldCaption}>{d.pointsSection.ledgerCaption}</figcaption>
          </figure>
        </div>
      </section>

      {/* Who can apply, and the way in */}
      <section className={`container ${s.section} ${s.apply}`} aria-labelledby="apply-title">
        <h2 id="apply-title">{d.apply.title}</h2>
        <div className={s.applyBody}>
          <p className="lead">{d.apply.lede}</p>
          <div className={s.applyActions}>
            <Link href={`${p}/register`} className="btn btn--quiet">{d.apply.cta}</Link>
            <Link href={`${p}/login`} className="link">{d.apply.secondary}</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
