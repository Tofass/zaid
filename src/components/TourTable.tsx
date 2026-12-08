import Link from "next/link";
import { tx, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { categories, resorts } from "@/config/catalog";
import type { Tour } from "@/lib/types";

export const daysLabel = (days: number[], d: Dict) =>
  days.length === 7 ? d.common.daily : [1, 2, 3, 4, 5, 6, 0].filter((x) => days.includes(x)).map((x) => d.common.weekdays[x]).join(", ");

export const fromPrice = (t: Tour) => (t.offers.length ? Math.min(...t.offers.map((x) => x.partnerPrice.adult)) : null);

/** One catalogue table for both the public site (prices hidden) and the partner account (prices shown). */
export default function TourTable({ tours, locale, d, base, showPrices }: { tours: Tour[]; locale: Locale; d: Dict; base: string; showPrices: boolean }) {
  return (
    <table className="table table--stack">
      <thead>
        <tr>
          <th scope="col">{d.catalog.colTour}</th>
          <th scope="col">{d.catalog.colResort}</th>
          <th scope="col">{d.catalog.colDays}</th>
          <th scope="col" className="num">{d.catalog.colDuration}</th>
          <th scope="col" className="num">{d.catalog.colPrice}</th>
        </tr>
      </thead>
      <tbody>
        {tours.map((t) => {
          const r = resorts.find((x) => x.slug === t.resort);
          const c = categories.find((x) => x.slug === t.category);
          const p = fromPrice(t);
          return (
            <tr key={t.slug}>
              <td data-primary>
                <Link href={`${base}/tour/?slug=${t.slug}`} className="tour-link">{tx(t.title, locale)}</Link>{t.isSample && <span className="badge-sample">{d.x.sample}</span>}
                <span className="tour-meta">{c ? `${tx(c.name, locale)}, ` : ""}{tx(t.short, locale)}</span>
              </td>
              <td data-label={d.catalog.colResort}>{r ? tx(r.name, locale) : t.resort}</td>
              <td data-label={d.catalog.colDays}>{daysLabel(t.days, d)}</td>
              <td data-label={d.catalog.colDuration} className="num">{t.durationHours} {d.common.hours}</td>
              <td data-label={d.catalog.colPrice} className="num">
                {showPrices && p !== null ? <strong>{d.common.from} {p} {d.common.eur}</strong> : <span className="muted">{d.common.pricesHidden}</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
