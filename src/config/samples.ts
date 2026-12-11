// Illustrations for the landing page only: what a voucher and a Points ledger look like. Both figures are captioned
// as examples on the page. Nothing here is read by the partner account, which shows real data from the server.
import type { PointsTx } from "@/lib/types";

export const sampleVoucher = {
  number: "ANT-26-004821",
  title: { ru: "Рафтинг в каньоне Кёпрюлю", tr: "Köprülü Kanyonu'nda rafting", en: "Rafting in the Köprülü canyon" },
  date: "05.12.2026",
  pickup: "08:20",
  hotel: "Example Resort Kemer",
  guests: "2 + 1",
  tourist: "Ivan Example",
};

export const sampleLedger: PointsTx[] = [
  { id: "p6", date: "2026-12-01", type: "redeem", amount: -10, status: "used", source: "ANT-26-004822" },
  { id: "p5", date: "2026-11-30", type: "referral_earn", amount: 12, status: "pending", source: "ANT-26-004851" },
  { id: "p4", date: "2026-11-26", type: "referral_earn", amount: 18, status: "active", source: "ANT-26-004812" },
  { id: "p3", date: "2026-11-19", type: "refund_clawback", amount: -6, status: "active", source: "ANT-26-004790" },
  { id: "p1", date: "2026-11-05", type: "referral_earn", amount: 24, status: "active", source: "ANT-26-004760" },
];
