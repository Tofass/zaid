// Shapes mirror the database design in docs/tech-project-ru.md, so the mock layer can be swapped for the API without touching the UI.
import type { L10n } from "@/i18n/config";

export type ResortSlug = "kemer" | "antalya" | "belek" | "side" | "alanya";
export type CategorySlug = "sea" | "nature" | "history" | "active";

export type RegionSlug = "antalya";
export interface Region { slug: RegionSlug; name: L10n; }
export interface Resort { slug: ResortSlug; region: RegionSlug; name: L10n; known: L10n; }

/** A pickup district inside a resort (for Alanya: Konaklı, Mahmutlar, ...). Coordinates are the OSM place node. */
export interface District {
  id: string;
  resort: ResortSlug;
  name: L10n;
  lat: number | null;
  lon: number | null;
  osm: string | null; // e.g. "node/252132961"
  hotels: number;
}

/** hotels (resort_id, name, pickup_zone). Names stay exactly as in the source and are never translated. */
export interface Hotel {
  id: string; // OSM object, e.g. "way/123456"
  resort_id: ResortSlug;
  district_id: string;
  name: string;
  kind: "hotel" | "apartment";
  lat: number;
  lon: number;
  pickup_zone: string | null; // null until organisers define pickup zones
}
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
  pickup?: string;
  days?: number[];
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
  isSample?: boolean;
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
  hotel: string; // name snapshot, also for hotels outside the list
  hotelId?: string; // hotels.id when picked from the list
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
  brand?: string;
  whatsapp?: string;
  paymentMethod?: "pay_on_tour" | "bank_transfer";
  canCancel?: boolean;
  // only in the detail view
  lines?: { kind: "adult" | "child" | "infant"; qty: number; unit: string }[];
  cancellation?: L10n;
  specialRequests?: string;
  voucher?: { verifyUrl: string; version: number } | null | false;
  history?: { field: string; to: string; at: string }[];
}

export type AccountStatus = "pending" | "active" | "info_requested" | "restricted" | "blocked" | "rejected";
export interface Me {
  id: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  firstName: string;
  lastName: string;
  language: string;
  country: string;
  status: AccountStatus;
  statusNote: string;
  isStaff: boolean;
  partner: { region: string; company: string; profession: string; referralCode: string | null } | null;
}

export interface PointsSummary { available: number; pending: number; earned: number; used: number; }
export interface Ticket { id: number; topic: string; message: string; reply: string; status: "open" | "answered" | "closed"; createdAt: string; booking: string | null; }

export type PointsType = "referral_earn" | "manual_credit" | "redeem" | "reversal" | "refund_clawback" | "expiry" | "admin_adjust";
export type PointsStatus = "pending" | "active" | "used" | "cancelled" | "expired";
export interface PointsTx { id: string | number; activatesAt?: string | null; date: string; type: PointsType; amount: number; status: PointsStatus; source: string; }

export interface Referral { name: string; registeredAt: string; status: "active" | "pending" | "restricted"; completed: number; points: number; }
