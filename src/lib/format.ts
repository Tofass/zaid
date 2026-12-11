import type { BookingStatus, PaymentStatus, Tour } from "./types";

export const fmtDate = (iso: string) => iso.split("-").reverse().join(".");
export const guests = (a: number, c: number, i: number) => [a, c, i].filter((x, idx) => idx === 0 || x > 0).join(" + ");

export const statusTone = (s: BookingStatus) =>
  s === "confirmed" || s === "completed" ? "status--ok"
  : s === "pending_confirmation" || s === "modified" || s === "draft" ? "status--wait"
  : "status--bad";

export const paymentTone = (p: PaymentStatus) =>
  p === "paid" ? "status--ok" : p === "unpaid" || p === "pending" ? "status--wait" : p === "pay_on_tour" ? "" : "status--bad";

export const bookingTab = (s: BookingStatus, p: PaymentStatus) => {
  if (p === "refunded" || p === "partially_refunded") return "refunded";
  if (s === "pending_confirmation" || s === "draft") return "pending";
  if (s === "confirmed" || s === "modified") return "confirmed";
  if (s === "completed") return "completed";
  return "cancelled";
};

/** Local calendar date as YYYY-MM-DD (toISOString would shift it by the time zone). */
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fmtDateTime = (iso: string) => { const d = new Date(iso); return `${fmtDate(isoDate(d))} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export const fromPrice = (t: Tour) => Math.min(...t.offers.map((x) => x.partnerPrice.adult));
/** Address of this site as the visitor sees it, for links that leave the page (QR codes, referral links). */
export const siteUrl = (path: string) => `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${path}`;
