import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { pointsLedger, pointsSummary } from "@/lib/mock/data";
import { fmtDate } from "@/lib/format";

export default async function Points({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const p = d.points;
  const s = pointsSummary(pointsLedger);
  const tone = (st: string) => (st === "active" ? "status--ok" : st === "pending" ? "status--wait" : st === "used" ? "" : "status--bad");
  return (
    <>
      <div className="app-head"><h1 className="app-title">{p.title}</h1></div>
      <dl className="stats">
        <div><dt>{p.available}</dt><dd>{s.available}</dd></div>
        <div><dt>{p.pending}</dt><dd>{s.pending}</dd></div>
        <div><dt>{p.used}</dt><dd>{s.used}</dd></div>
        <div><dt>{p.cancelled}</dt><dd>{s.cancelled}</dd></div>
      </dl>
      <div className="dash">
        <section className="app-section" aria-labelledby="ph">
          <h2 id="ph">{p.history}</h2>
          <table className="table table--stack">
            <thead>
              <tr><th scope="col">{p.colDate}</th><th scope="col">{p.colType}</th><th scope="col">{p.colSource}</th><th scope="col">{p.colStatus}</th><th scope="col" className="num">{p.colAmount}</th></tr>
            </thead>
            <tbody>
              {pointsLedger.map((t) => (
                <tr key={t.id}>
                  <td data-label={p.colDate} className="num" style={{ textAlign: "left" }}>{fmtDate(t.date)}</td>
                  <td data-primary>{p.types[t.type]}</td>
                  <td data-label={p.colSource} className="num" style={{ textAlign: "left" }}>{t.source}</td>
                  <td data-label={p.colStatus}><span className={`status ${tone(t.status)}`}>{p.statuses[t.status]}</span></td>
                  <td data-label={p.colAmount} className="num"><strong>{t.amount > 0 ? `+${t.amount}` : `−${Math.abs(t.amount)}`}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="app-section" aria-labelledby="pr">
          <h2 id="pr">{p.rulesTitle}</h2>
          <ul className="notes">{d.pointsSection.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="small muted" style={{ marginTop: "var(--space-md)" }}>{d.pointsSection.rateLabel}: <span className="fill">{d.pointsSection.rateFill}</span></p>
        </section>
      </div>
    </>
  );
}
