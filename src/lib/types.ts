// Shapes mirror the database design in docs/tech-project-ru.md, so the mock layer can be swapped for the API without touching the UI.
import type { L10n } from "@/i18n/config";

export type ResortSlug = "kemer" | "antalya" | "belek" | "side" | "alanya";
export type CategorySlug = "sea" | "nature" | "history" | "active";

export interface Resort { slug: ResortSlug; name: L10n; known: L10n; }
export interface Category { slug: CategorySlug; name: L10n; }

export interface Money { adult: number; child: number; infant: number; }

/** tour_offers + current partner price (net price and markup stay server-side, never sent to partners) */
export interface Offer {
  id: string;
  brand: string; // display_brand, never the organiser's contacts
  currency: "EUR";
  partnerPrice: Money;
  cancellation: L10n;
  priceUpdatedAt: string;
}

export interface Tour {
  slug: string;
  resort: ResortSlug;
  category: CategorySlug;
  title: L10n;
  short: L10n;
  program: L10n[];
  includes: L10n[];
  excludes: L10n[];
  bring: L10n[];
  limits: L10n;
  days: number[]; // 0 = Sunday
  pickup: string; // "08:10–08:40"
  durationHours: number;
  languages: string[];
  offers: Offer[];
}

export type BookingStatus = "draft" | "pending_confirmation" | "confirmed" | "modified" | "completed" | "cancelled_by_partner" | "cancelled_by_organizer" | "no_show" | "disputed";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "pay_on_tour" | "refunded" | "partially_refunded";

export interface Booking {
  id: string;
  number: string;
  tourSlug: string;
  offerId: string;
  date: string;
  pickupTime: string;
  adults: number;
  children: number;
  infants: number;
  leadName: string;
  phone: string;
  hotel: string;
  room?: string;
  touristLanguage: string;
  status: BookingStatus;
  payment: PaymentStatus;
  // snapshot, fixed at creation
  currency: "EUR";
  partnerTotal: number;
  pointsUsed: number;
  amountDue: number;
  createdAt: string;
}

export type PointsType = "referral_earn" | "manual_credit" | "redeem" | "reversal" | "refund_clawback" | "expiry" | "admin_adjust";
export type PointsStatus = "pending" | "active" | "used" | "cancelled" | "expired";
export interface PointsTx { id: string; date: string; type: PointsType; amount: number; status: PointsStatus; source: string; }

export interface Referral { name: string; registeredAt: string; status: "active" | "pending" | "restricted"; completed: number; points: number; }
