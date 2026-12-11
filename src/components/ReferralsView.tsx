"use client";
import { useEffect, useState } from "react";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useApi } from "@/lib/useApi";
import { fmtDate, siteUrl } from "@/lib/format";
import type { ReferralsData } from "@/lib/types";
import CopyField from "./CopyField";
import LoadState from "./LoadState";
import Qr from "./Qr";

export default function ReferralsView({ d, locale }: { d: Dict; locale: Locale }) {
  const r = d.referrals;
  const res = useApi<ReferralsData>("/referrals/");
  const code = res.data?.code;
  const [link, setLink] = useState("");
  useEffect(() => { if (code) setLink(siteUrl(`/${locale}/register/?ref=${code}`)); }, [code, locale]);
  const tone = (s: string) => (s === "active" ? "status--ok" : s === "pending" ? "status--wait" : "status--bad");
  const head = <div className="app-head"><h1 className="app-title">{r.title}</h1><p>{r.lede}</p></div>;
  if (!res.data) return <>{head}<LoadState d={d} error={res.error} reload={res.reload} /></>;
  return (
    <>
      {head}
      <div className="ref-grid">
        <div style={{ display: "grid", gap: "var(--space-xs)" }}>
          <CopyField id="ref-link" label={r.link} value={link} copy={d.common.copy} copied={d.common.copied} />
          <CopyField id="ref-code" label={r.code} value={res.data.code} copy={d.common.copy} copied={d.common.copied} />
        </div>
        <figure style={{ margin: 0 }}>
          {link && <Qr className="ref-qr" label={r.qr} value={link} />}
          <figcaption className="small muted" style={{ marginTop: "var(--space-xs)" }}>{r.qr}</figcaption>
        </figure>
      </div>
      <section className="app-section" aria-labelledby="inv">
        <h2 id="inv">{r.invited}</h2>
        {res.data.invited.length ? (
          <table className="table table--stack">
            <thead>
              <tr><th scope="col">{r.colName}</th><th scope="col">{r.colRegistered}</th><th scope="col">{r.colStatus}</th><th scope="col" className="num">{r.colCompleted}</th><th scope="col" className="num">{r.colPoints}</th></tr>
            </thead>
            <tbody>
              {res.data.invited.map((x, i) => (
                <tr key={`${x.name}-${i}`}>
                  <td data-primary>{x.name}</td>
                  <td data-label={r.colRegistered}>{fmtDate(x.registeredAt)}</td>
                  <td data-label={r.colStatus}><span className={`status ${tone(x.status)}`}>{r.accStatus[x.status]}</span></td>
                  <td data-label={r.colCompleted} className="num">{x.completed}</td>
                  <td data-label={r.colPoints} className="num">{x.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty"><p>{r.empty}</p></div>}
      </section>
    </>
  );
}
