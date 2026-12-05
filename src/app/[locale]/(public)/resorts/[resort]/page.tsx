import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, locales, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { resorts, tours } from "@/lib/mock/data";
import { getDistricts, hasHotelList, hotelDataMeta } from "@/lib/geo";
import { fmtDate } from "@/lib/format";
import TourTable from "@/components/TourTable";

// One page per resort that has its districts and hotels in the data. Today that is Alanya; other resorts appear here
// as soon as their districts are added to src/lib/geo.ts.
export const dynamicParams = false;
export function generateStaticParams() {
  return locales.flatMap((locale) => resorts.filter((r) => hasHotelList(r.slug)).map((r) => ({ locale, resort: r.slug })));
}

export default async function ResortPage({ params }: { params: Promise<{ locale: string; resort: string }> }) {
  const { locale: raw, resort: slug } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const r = resorts.find((x) => x.slug === slug);
  if (!r || !hasHotelList(r.slug)) notFound();
  const d = getDict(locale);
  const t = d.resortPage;
  const p = `/${locale}`;
  const districts = getDistricts(r.slug).filter((x) => x.id !== "other" || x.hotels > 0);
  const list = tours.filter((x) => x.resort === r.slug);

  return (
    <main id="main" className="container page">
      <div className="page-head">
        <h1 className="page-title">{tx(r.name, locale)}: {t.titleTail}</h1>
        <p className="lead">{t.lede}</p>
      </div>

      <table className="table district-table">
        <thead>
          <tr>
            <th scope="col">{t.colNo}</th>
            <th scope="col">{t.colDistrict}</th>
            <th scope="col" className="num">{t.colHotels}</th>
          </tr>
        </thead>
        <tbody>
          {districts.map((x, i) => (
            <tr key={x.id}>
              <td>{String(i + 1).padStart(2, "0")}</td>
              <th scope="row">{tx(x.name, locale)}</th>
              <td className={`num ${x.hotels ? "" : "zero"}`}>{x.hotels || t.zero}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted resort-source">
        {t.source} {fmtDate(hotelDataMeta.osmBase.slice(0, 10))}. {t.sourceTail}{" "}
        <a className="link" href="https://www.openstreetmap.org/copyright" rel="license">© OpenStreetMap, ODbL</a>
      </p>

      <section className="resort-tours" aria-labelledby="resort-tours">
        <h2 id="resort-tours" className="h-sub">{t.tours}</h2>
        <TourTable tours={list} locale={locale} d={d} base={p} showPrices={false} />
        <Link className="btn btn--quiet" href={`${p}/tours?resort=${r.slug}`}>{t.allTours}</Link>
      </section>
    </main>
  );
}
