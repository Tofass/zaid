"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { brand } from "@/config/brand";
import { getReferrals } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { fmtDate } from "@/lib/format";
import CopyField from "../CopyField";
import { Loading, LoadError } from "../Load";

export default function ReferralsView({ d, locale }: { d: Dict; locale: Locale }) {
  const r = d.referrals;
  const data = useLoad(getReferrals);
  const code = data.data?.code ?? "";
  const link = code ? `https://${brand.domain}/${locale}/register/?ref=${code}` : "";
  const [qr, setQr] = useState("");
  useEffect(() => { if (link) QRCode.toString(link, { type: "svg", margin: 0 }).then(setQr); }, [link]);
  const tone = (s: string) => (s === "active" ? "status--ok" : s === "pending" ? "status--wait" : "status--bad");
  return (
    <>
      <div className="app-head">
        <h1 className="app-title">{r.title}</h1>
        <p>{r.lede}</p>
      </div>
      {data.error ? <LoadError d={d} error={data.error} retry={data.reload} /> : !data.data ? <Loading d={d} /> : (
        <>
          <div className="ref-grid">
            <div style={{ display: "grid", gap: "var(--space-xs)" }}>
              <CopyField id="ref-link" label={r.link} value={link} copy={d.common.copy} copied={d.common.copied} />
              <CopyField id="ref-code" label={r.code} value={code} copy={d.common.copy} copied={d.common.copied} />
            </div>
            <figure style={{ margin: 0 }}>
              {qr && <span className="ref-qr" role="img" aria-label={r.qr} dangerouslySetInnerHTML={{ __html: qr }} />}
              <figcaption className="small muted" style={{ marginTop: "var(--space-xs)" }}>{r.qr}</figcaption>
            </figure>
          </div>
          <section className="app-section" aria-labelledby="inv">
            <h2 id="inv">{r.invited}</h2>
            {data.data.referrals.length ? (
              <table className="table table--stack">
                <thead>
                  <tr><th scope="col">{r.colName}</th><th scope="col">{r.colRegistered}</th><th scope="col">{r.colStatus}</th><th scope="col" className="num">{r.colCompleted}</th><th scope="col" className="num">{r.colPoints}</th></tr>
                </thead>
                <tbody>
                  {data.data.referrals.map((x, i) => (
                    <tr key={i}>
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
      )}
    </>
  );
}
