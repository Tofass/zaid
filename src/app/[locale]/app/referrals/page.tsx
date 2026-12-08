import { brand } from "@/config/brand";
import QRCode from "qrcode";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { partner, referrals } from "@/lib/mock/data";
import { fmtDate } from "@/lib/format";
import CopyField from "@/components/CopyField";

export default async function Referrals({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const r = d.referrals;
  const link = `https://${brand.domain}/${locale}/register?ref=${partner.referralCode}`;
  const qr = await QRCode.toString(link, { type: "svg", margin: 0 });
  const tone = (s: string) => (s === "active" ? "status--ok" : s === "pending" ? "status--wait" : "status--bad");
  return (
    <>
      <div className="app-head">
        <h1 className="app-title">{r.title}</h1>
        <p>{r.lede}</p>
      </div>
      <div className="ref-grid">
        <div style={{ display: "grid", gap: "var(--space-xs)" }}>
          <CopyField id="ref-link" label={r.link} value={link} copy={d.common.copy} copied={d.common.copied} />
          <CopyField id="ref-code" label={r.code} value={partner.referralCode} copy={d.common.copy} copied={d.common.copied} />
        </div>
        <figure style={{ margin: 0 }}>
          <span className="ref-qr" role="img" aria-label={r.qr} dangerouslySetInnerHTML={{ __html: qr }} />
          <figcaption className="small muted" style={{ marginTop: "var(--space-xs)" }}>{r.qr}</figcaption>
        </figure>
      </div>
      <section className="app-section" aria-labelledby="inv">
        <h2 id="inv">{r.invited}</h2>
        {referrals.length ? (
          <table className="table table--stack">
            <thead>
              <tr><th scope="col">{r.colName}</th><th scope="col">{r.colRegistered}</th><th scope="col">{r.colStatus}</th><th scope="col" className="num">{r.colCompleted}</th><th scope="col" className="num">{r.colPoints}</th></tr>
            </thead>
            <tbody>
              {referrals.map((x) => (
                <tr key={x.name}>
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
