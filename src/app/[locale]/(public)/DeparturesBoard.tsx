"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { nameOf, resorts } from "@/config/taxonomy";
import { useCatalogue } from "@/lib/useApi";
import { fmtDate, isoDate } from "@/lib/format";
import s from "./landing.module.css";

const ROWS = 4;

/** The hero's board: tours from the catalogue that run tomorrow, earliest pickup first. */
export default function DeparturesBoard({ d, locale }: { d: Dict; locale: Locale }) {
  const cat = useCatalogue();
  // Tomorrow is the visitor's tomorrow, so it is worked out in the browser, after the static page has loaded.
  const [tomorrow, setTomorrow] = useState<Date | null>(null);
  useEffect(() => { const t = new Date(); t.setDate(t.getDate() + 1); setTomorrow(t); }, []);
  const rows = tomorrow && cat.data
    ? cat.data.tours.filter((t) => t.days.includes(tomorrow.getDay())).sort((a, b) => a.pickup.localeCompare(b.pickup)).slice(0, ROWS)
    : null;
  const iso = tomorrow ? isoDate(tomorrow) : "";

  return (
    <figure className={`container ${s.boardWrap}`}>
      <div className={s.board} aria-busy={!rows && !cat.error}>
        <p className={s.boardHead}>
          <span>{d.hero.board}</span>
          {iso && <time dateTime={iso}>{fmtDate(iso)}</time>}
        </p>
        <table className={s.boardTable}>
          <thead>
            <tr>
              <th scope="col">{d.hero.colTime}</th>
              <th scope="col">{d.hero.colTour}</th>
              <th scope="col" className={s.hideSm}>{d.hero.colResort}</th>
              <th scope="col" className={s.right}>{d.hero.colLang}</th>
            </tr>
          </thead>
          <tbody>
            {rows?.map((t) => (
              <tr key={t.slug}>
                <td className={s.time}>{t.pickup.slice(0, 5)}</td>
                <td><Link href={`/${locale}/tours/view?slug=${t.slug}`}>{tx(t.title, locale)}</Link></td>
                <td className={s.hideSm}>{nameOf(resorts, t.resort, locale)}</td>
                <td className={s.right}>{t.languages.join(" ")}</td>
              </tr>
            ))}
            {!rows?.length && (
              // Keeps the board's height while loading, and says so plainly when there is nothing to list.
              <tr><td colSpan={4}>{cat.error ? d.common.serverDown : rows ? d.hero.boardEmpty : d.common.loading}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <figcaption className={s.caption}>{d.hero.boardCaption}</figcaption>
    </figure>
  );
}
