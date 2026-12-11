"use client";
import { useSearchParams } from "next/navigation";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { useApi } from "@/lib/useApi";
import { fmtDate, guests, statusTone } from "@/lib/format";
import type { VoucherCheck } from "@/lib/types";
import LoadState from "./LoadState";

/** What the QR on a voucher opens: is this voucher real and still valid. No contacts of the tourist are shown. */
export default function VoucherCheckView({ d, locale }: { d: Dict; locale: Locale }) {
  const token = useSearchParams().get("t");
  const res = useApi<VoucherCheck>(token ? `/public/voucher/${encodeURIComponent(token)}/` : null, { anonymous: true });
  const v = d.voucher;
  if (!token || res.error?.status === 404) return <><h1 className="page-title">{v.checkTitle}</h1><p className="notice notice--warn">{v.checkNotFound}</p></>;
  const x = res.data;
  if (!x) return <><h1 className="page-title">{v.checkTitle}</h1><LoadState d={d} error={res.error} reload={res.reload} /></>;
  return (
    <>
      <h1 className="page-title">{v.checkTitle}</h1>
      <p className={`notice ${x.valid ? "" : "notice--warn"}`} role="status"><strong>{x.valid ? v.checkValid : v.checkInvalid}</strong></p>
      <dl className="review-dl">
        <div><dt>{v.number}</dt><dd className="num">{x.number}</dd></div>
        <div><dt>{v.tour}</dt><dd>{tx(x.tourTitle, locale)}</dd></div>
        <div><dt>{v.date}</dt><dd>{fmtDate(x.date)}</dd></div>
        <div><dt>{v.pickup}</dt><dd>{x.pickupTime}</dd></div>
        <div><dt>{v.guests}</dt><dd>{guests(x.adults, x.children, x.infants)}</dd></div>
        <div><dt>{d.bookings.colStatus}</dt><dd><span className={`status ${statusTone(x.status)}`}>{d.status[x.status]}</span></dd></div>
      </dl>
    </>
  );
}
