import { tx, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { categories, resorts } from "@/lib/mock/data";
import type { Tour } from "@/lib/types";

export type Filters = { resort?: string; cat?: string; q?: string; date?: string };

export const applyFilters = (list: Tour[], f: Filters, locale: Locale) =>
  list.filter((t) =>
    (!f.resort || t.resort === f.resort) &&
    (!f.cat || t.category === f.cat) &&
    (!f.q || tx(t.title, locale).toLowerCase().includes(f.q.toLowerCase())) &&
    (!f.date || isNaN(Date.parse(f.date)) || t.days.includes(new Date(f.date + "T12:00:00").getDay())),
  );

/** Filters live in the URL (GET form), so a filtered view can be shared and survives reload. */
export default function CatalogFilters({ f, d, locale, action }: { f: Filters; d: Dict; locale: Locale; action: string }) {
  return (
    <form className="filters" action={action} method="get" role="search">
      <div className="field">
        <label htmlFor="f-q">{d.catalog.search}</label>
        <input id="f-q" className="input" name="q" type="search" defaultValue={f.q ?? ""} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="f-resort">{d.catalog.resort}</label>
        <select id="f-resort" className="select" name="resort" defaultValue={f.resort ?? ""}>
          <option value="">{d.hero.anyResort}</option>
          {resorts.map((r) => <option key={r.slug} value={r.slug}>{tx(r.name, locale)}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="f-cat">{d.catalog.category}</label>
        <select id="f-cat" className="select" name="cat" defaultValue={f.cat ?? ""}>
          <option value="">{d.catalog.anyCategory}</option>
          {categories.map((c) => <option key={c.slug} value={c.slug}>{tx(c.name, locale)}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="f-date">{d.hero.date}</label>
        <input id="f-date" className="input" name="date" type="date" defaultValue={f.date ?? ""} />
      </div>
      <button className="btn btn--quiet" type="submit">{d.hero.search}</button>
    </form>
  );
}
