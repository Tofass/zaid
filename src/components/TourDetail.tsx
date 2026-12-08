import Link from "next/link";
import { tx, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { categories, resorts } from "@/config/catalog";
import type { Tour } from "@/lib/types";
import { daysLabel } from "./TourTable";

export default function TourDetail({ t, locale, d, base, partner }: { t: Tour; locale: Locale; d: Dict; base: string; partner: boolean }) {
  const r = resorts.find((x) => x.slug === t.resort) ?? { name: { ru: t.resort, tr: t.resort, en: t.resort } };
  const c = categories.find((x) => x.slug === t.category) ?? { name: { ru: t.category, tr: t.category, en: t.category } };
  const list = (items: { ru: string; tr: string; en: string }[]) => <ul className="plain">{items.map((i, n) => <li key={n}>{tx(i, locale)}</li>)}</ul>;
  return (
    <article className="tour">
      <nav className="crumbs" aria-label="breadcrumbs"><Link href={`${base}/tours`} className="link">{d.catalog.title}</Link> / {tx(r.name, locale)}</nav>
      <header className="tour-head">
        <h1 className="page-title">{tx(t.title, locale)}{t.isSample && <span className="badge-sample">{d.x.sample}</span>}</h1>
        <p className="lead">{tx(t.short, locale)}</p>
      </header>

      <dl className="facts">
        <div><dt>{d.catalog.resort}</dt><dd>{tx(r.name, locale)}</dd></div>
        <div><dt>{d.catalog.category}</dt><dd>{tx(c.name, locale)}</dd></div>
        <div><dt>{d.common.days}</dt><dd>{daysLabel(t.days, d)}</dd></div>
        <div><dt>{d.tour.pickup}</dt><dd className="num">{t.pickup}</dd></div>
        <div><dt>{d.tour.duration}</dt><dd className="num">{t.durationHours} {d.common.hours}</dd></div>
        <div><dt>{d.tour.languages}</dt><dd>{t.languages.join(", ")}</dd></div>
      </dl>

      <div className="tour-body">
        <section className="tour-text">
          <h2 className="h-sub">{d.tour.program}</h2>
          <ol className="program">{t.program.map((p, i) => <li key={i}>{tx(p, locale)}</li>)}</ol>
          <div className="two">
            <section><h3>{d.tour.includes}</h3>{list(t.includes)}</section>
            <section><h3>{d.tour.excludes}</h3>{list(t.excludes)}</section>
            <section><h3>{d.tour.bring}</h3>{list(t.bring)}</section>
            <section><h3>{d.tour.limits}</h3><p>{tx(t.limits, locale)}</p></section>
          </div>
        </section>

        <aside className="offers" aria-labelledby="offers-title">
          <h2 id="offers-title" className="h-sub">{d.tour.offers}</h2>
          {partner ? (
            t.offers.map((o) => (
              <section key={o.id} className="offer">
                <h3>{d.tour.offerBrand}: {o.brand}</h3>
                <table className="price-table">
                  <tbody>
                    <tr><th scope="row">{d.common.adult}</th><td className="num">{o.partnerPrice.adult} {d.common.eur}</td></tr>
                    <tr><th scope="row">{d.common.child}</th><td className="num">{o.partnerPrice.child} {d.common.eur}</td></tr>
                    <tr><th scope="row">{d.common.infant}</th><td className="num">{o.partnerPrice.infant} {d.common.eur}</td></tr>
                  </tbody>
                </table>
                <p className="small muted">{d.tour.cancellation}: {tx(o.cancellation, locale)}</p>
                <p className="small muted">{d.tour.priceUpdated}: {o.priceUpdatedAt.split("-").reverse().join(".")}</p>
                {o.pickup && o.pickup !== t.pickup && <p className="small muted">{d.tour.pickup}: {o.pickup}</p>}
                <Link className="btn" href={`${base}/book/?offer=${o.id}`}>{d.catalog.book}</Link>
              </section>
            ))
          ) : (
            <section className="offer">
              <p>{d.common.loginToSee}</p>
              <Link className="btn" href={`${base}/register`}>{d.nav.apply}</Link>
              <Link className="link" href={`${base}/login`}>{d.nav.login}</Link>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
