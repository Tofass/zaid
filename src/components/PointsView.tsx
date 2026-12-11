"use client";
import type { Dict } from "@/i18n";
import { useApi } from "@/lib/useApi";
import { fmtDate } from "@/lib/format";
import type { PointsData } from "@/lib/types";
import LoadState from "./LoadState";

export default function PointsView({ d }: { d: Dict }) {
  const p = d.points;
  const res = useApi<PointsData>("/points/");
  const tone = (st: string) => (st === "active" ? "status--ok" : st === "pending" ? "status--wait" : st === "used" ? "" : "status--bad");
  if (!res.data) return <><div className="app-head"><h1 className="app-title">{p.title}</h1></div><LoadState d={d} error={res.error} reload={res.reload} /></>;
  const { summary: s, ledger, rules } = res.data;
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
          {ledger.length ? (
            <table className="table table--stack">
              <thead>
                <tr><th scope="col">{p.colDate}</th><th scope="col">{p.colType}</th><th scope="col">{p.colSource}</th><th scope="col">{p.colStatus}</th><th scope="col" className="num">{p.colAmount}</th></tr>
              </thead>
              <tbody>
                {ledger.map((t) => (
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
          ) : <div className="empty"><p>{p.empty}</p></div>}
        </section>
        <section className="app-section" aria-labelledby="pr">
          <h2 id="pr">{p.rulesTitle}</h2>
          <ul className="notes">
            {d.pointsSection.rules.map((r) => <li key={r}>{r}</li>)}
            <li>{p.ruleEarn.replace("{n}", String(rules.earnPct))}</li>
            <li>{p.ruleHold.replace("{n}", String(rules.holdDays))}</li>
          </ul>
        </section>
      </div>
    </>
  );
}
