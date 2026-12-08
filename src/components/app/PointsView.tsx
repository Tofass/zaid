"use client";
import type { Dict } from "@/i18n";
import { getPoints } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { fmtDate } from "@/lib/format";
import { Loading, LoadError } from "../Load";

export default function PointsView({ d }: { d: Dict }) {
  const p = d.points;
  const data = useLoad(getPoints);
  const tone = (st: string) => (st === "active" ? "status--ok" : st === "pending" ? "status--wait" : st === "used" ? "" : "status--bad");
  if (data.error) return <LoadError d={d} error={data.error} retry={data.reload} />;
  if (!data.data) return <Loading d={d} />;
  const { summary: s, ledger } = data.data;
  return (
    <>
      <div className="app-head"><h1 className="app-title">{p.title}</h1></div>
      <dl className="stats">
        <div><dt>{p.available}</dt><dd>{s.available}</dd></div>
        <div><dt>{p.pending}</dt><dd>{s.pending}</dd></div>
        <div><dt>{p.used}</dt><dd>{s.used}</dd></div>
      </dl>
      <div className="dash">
        <section className="app-section" aria-labelledby="ph">
          <h2 id="ph">{p.history}</h2>
          {ledger.length ? (
            <table className="table table--stack">
              <thead>
                <tr><th scope="col">{p.colDate}</th><th scope="col">{p.colType}</th><th scope="col">{p.colSource}</th><th scope="col">{p.colStatus}</th><th scope="col" className="num">{p.colAmount}</th></tr>
              </thead>
              <tbody>
                {ledger.map((t) => {
                  // An earn on hold is "pending" until its activation date, then counts as active.
                  const st = t.status === "pending" && t.activatesAt && t.activatesAt <= new Date().toISOString().slice(0, 10) ? "active" : t.status;
                  return (
                    <tr key={t.id}>
                      <td data-label={p.colDate} className="num" style={{ textAlign: "left" }}>{fmtDate(t.date)}</td>
                      <td data-primary>{p.types[t.type]}</td>
                      <td data-label={p.colSource} className="num" style={{ textAlign: "left" }}>{t.source}</td>
                      <td data-label={p.colStatus}><span className={`status ${tone(st)}`}>{p.statuses[st]}</span>{st === "pending" && t.activatesAt ? <small className="muted"> → {fmtDate(t.activatesAt)}</small> : null}</td>
                      <td data-label={p.colAmount} className="num"><strong>{t.amount > 0 ? `+${t.amount}` : `−${Math.abs(t.amount)}`}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <div className="empty"><p>—</p></div>}
        </section>
        <section className="app-section" aria-labelledby="pr">
          <h2 id="pr">{p.rulesTitle}</h2>
          <ul className="notes">{d.pointsSection.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="small muted" style={{ marginTop: "var(--space-md)" }}>{d.x.pointsRate}</p>
        </section>
      </div>
    </>
  );
}
