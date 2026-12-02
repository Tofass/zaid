import type { BookingStatus, PaymentStatus } from "./types";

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
