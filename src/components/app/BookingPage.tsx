"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { brand } from "@/config/brand";
import { live, ApiError } from "@/lib/api";
import { cancelBooking, getBooking, getTour } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { fmtDate, fmtPhone, guests, paymentTone, statusTone } from "@/lib/format";
import VoucherActions from "../VoucherActions";
import { errText, Loading, LoadError } from "../Load";

export default function BookingPage({ d, locale }: { d: Dict; locale: Locale }) {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const created = sp.get("created") === "1";
  const data = useLoad(async () => {
    const x = await getBooking(id);
    return { x, t: x ? await getTour(x.tourSlug, true) : null };
  }, id);
  const [qr, setQr] = useState("");
  const [cancelMsg, setCancelMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const x = data.data?.x;
  // Demo bookings have no server voucher: their QR points at the demo check URL.
  const verifyUrl = x?.voucher ? x.voucher.verifyUrl : !live && x && ["confirmed", "completed"].includes(x.status) ? `https://${brand.domain}/v/${x.number}` : "";
  useEffect(() => {
    if (verifyUrl) QRCode.toString(verifyUrl, { type: "svg", margin: 0 }).then(setQr);
  }, [verifyUrl]);

  if (data.error) return <LoadError d={d} error={data.error} retry={data.reload} />;
  if (!data.data) return <Loading d={d} />;
  const b = `/${locale}/app`;
  if (!x) {
    return (
      <div className="empty">
        <h1 className="empty-title">{d.x.notFound}</h1>
        <p>{d.x.bookingGone}</p>
        <Link className="btn btn--quiet" href={`${b}/bookings`}>{d.bookings.title}</Link>
      </div>
    );
  }
  const t = data.data.t;
  const v = d.voucher;
  const title = t ? tx(t.title, locale) : x.tourSlug;
  const share = `${v.title} ${x.number}\n${title}\n${v.date}: ${fmtDate(x.date)}, ${v.pickup}: ${x.pickupTime}\n${v.hotel}: ${x.hotel}${verifyUrl ? `\n${d.x.verifyLink}: ${verifyUrl}` : ""}`;
  const support = brand.supportWhatsApp;
  const cancellation = x.cancellation ? tx(x.cancellation, locale) : "";

  const onCancel = async () => {
    if (!window.confirm(d.x.cancelConfirm)) return;
    setBusy(true);
    try {
      await cancelBooking(x.id, "");
      data.reload();
      setCancelMsg("");
    } catch (e) {
      setCancelMsg(errText(d, e instanceof ApiError ? e.code : "error"));
    }
    setBusy(false);
  };

  return (
    <div className="voucher-page">
      <nav className="crumbs no-print" aria-label="breadcrumbs"><Link className="link" href={`${b}/bookings`}>{d.bookings.title}</Link> / {x.number}</nav>
      {created && <p className="notice page-note no-print" role="status">{d.x.created}</p>}
      <div className="app-head no-print">
        <h1 className="app-title">{verifyUrl ? v.title : x.number}</h1>
        <span className={`status ${statusTone(x.status)}`}>{d.status[x.status]}</span>
      </div>

      <article className="v-card" aria-label={`${v.title} ${x.number}`}>
        <div className="v-top">
          <strong>{brand.name}</strong>
          <span className="num">{v.number}: {x.number}</span>
        </div>
        <h2 className="v-title">{title}</h2>
        <dl className="v-grid">
          <div><dt>{v.date}</dt><dd>{fmtDate(x.date)}</dd></div>
          <div><dt>{v.pickup}</dt><dd>{x.pickupTime}</dd></div>
          <div><dt>{v.hotel}</dt><dd>{x.hotel}{x.room ? `, ${x.room}` : ""}</dd></div>
          <div><dt>{v.tourist}</dt><dd>{x.leadName}</dd></div>
          <div><dt>{d.common.adults}</dt><dd>{x.adults}</dd></div>
          <div><dt>{d.common.children}</dt><dd>{x.children}</dd></div>
          <div><dt>{d.common.infants}</dt><dd>{x.infants}</dd></div>
          <div><dt>{v.payment}</dt><dd><span className={`status ${paymentTone(x.payment)}`}>{d.payment[x.payment]}</span></dd></div>
          {x.brand && <div><dt>{d.tour.offerBrand}</dt><dd>{x.brand}</dd></div>}
        </dl>
        <div className="v-foot">
          <div style={{ display: "grid", gap: "var(--space-sm)" }}>
            {t && t.bring.length > 0 && <p><strong>{v.bring}:</strong> {t.bring.map((i) => tx(i, locale)).join(", ")}</p>}
            {verifyUrl ? <p>{v.note}</p> : <p className="muted">{d.x.voucherPending}</p>}
            {support && <p>{v.support}: {fmtPhone(support)}</p>}
            <p className="muted">{d.voucher.guests}: {guests(x.adults, x.children, x.infants)}, {d.booking.total}: {x.amountDue} {d.common.eur}{x.pointsUsed ? ` (Points −${x.pointsUsed})` : ""}</p>
            {cancellation && <p className="small muted">{d.tour.cancellation}: {cancellation}</p>}
          </div>
          {qr && <span className="v-qr" role="img" aria-label={`QR ${x.number}`} dangerouslySetInnerHTML={{ __html: qr }} />}
        </div>
      </article>

      <div style={{ marginTop: "var(--space-xl)" }}>
        {verifyUrl && <VoucherActions d={d} shareText={share} phone={x.whatsapp || x.phone} />}
        {x.canCancel && (
          <div className="actions no-print" style={{ marginTop: "var(--space-lg)" }}>
            <button className="btn btn--quiet" type="button" onClick={onCancel} disabled={busy}>{d.x.cancelBooking}</button>
            <p className="help help--error" aria-live="polite">{cancelMsg}</p>
          </div>
        )}
      </div>
    </div>
  );
}
