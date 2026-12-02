"use client";
import type { Dict } from "@/i18n";

export default function VoucherActions({ d, shareText, phone }: { d: Dict; shareText: string; phone: string }) {
  const wa = `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(shareText)}`;
  const mail = `mailto:?subject=${encodeURIComponent(d.voucher.title)}&body=${encodeURIComponent(shareText)}`;
  return (
    <div className="actions no-print">
      <button className="btn" type="button" onClick={() => window.print()}>{d.voucher.pdf}</button>
      <a className="btn btn--quiet" href={wa} target="_blank" rel="noopener noreferrer">{d.voucher.whatsapp}</a>
      <a className="btn btn--quiet" href={mail}>{d.voucher.email}</a>
      <p className="small muted">{d.voucher.pdfHint}</p>
    </div>
  );
}
