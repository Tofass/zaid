"use client";
import Link from "next/link";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { resorts } from "@/config/catalog";
import { getTours } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";

/** Tomorrow's departures, computed from the catalogue: tours whose days include tomorrow, by pickup time. */
export default function DeparturesBoard({ d, locale, s }: { d: Dict; locale: Locale; s: Record<string, string> }) {
  const tours = useLoad(() => getTours(false));
  const tomorrow = new Date(Date.now() + 864e5);
  const iso = tomorrow.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  const dow = new Date(iso + "T12:00:00").getDay();
  const rows = (tours.data ?? []).filter((t) => t.days.includes(dow) && t.pickup).sort((a, b) => a.pickup.localeCompare(b.pickup)).slice(0, 5);
  const p = `/${locale}`;
  return (
    <div className={s.board}>
      <p className={s.boardHead}>
        <span>{d.hero.board}</span>
        <time dateTime={iso}>{iso.split("-").reverse().join(".")}</time>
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
          {rows.map((t) => {
            const r = resorts.find((x) => x.slug === t.resort);
            return (
              <tr key={t.slug}>
                <td className={s.time}>{t.pickup.split("–")[0]}</td>
                <td><Link href={`${p}/tour/?slug=${t.slug}`}>{tx(t.title, locale)}</Link></td>
                <td className={s.hideSm}>{r ? tx(r.name, locale) : t.resort}</td>
                <td className={s.hideSm}>{t.languages.join(" ")}</td>
                <td className={s.right}>{t.durationHours} {d.common.hours}</td>
              </tr>
            );
          })}
          {tours.data && rows.length === 0 && <tr><td colSpan={5} className={s.hideSm}>—</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
