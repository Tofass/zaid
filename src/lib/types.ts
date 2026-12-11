// Shapes of what the server sends (backend/*/api.py). The screens use only these.
import type { L10n } from "@/i18n/config";

export type ResortSlug = string;
export type CategorySlug = string;

export type RegionSlug = "antalya";
export interface Region { slug: RegionSlug; name: L10n; }
export interface Resort { slug: ResortSlug; region: RegionSlug; name: L10n; known: L10n; }
export interface Category { slug: CategorySlug; name: L10n; }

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

/** Hotel names stay exactly as in the source and are never translated. */
export interface Hotel {
  id: string; // OSM object, e.g. "way/123456"
  resort_id: ResortSlug;
  district_id: string;
  name: string;
  kind: "hotel" | "apartment";
  lat: number | null;
  lon: number | null;
  pickup_zone: string | null; // null until organisers define pickup zones
  pickup_time: string | null; // e.g. "07:40–08:10"
}

export interface Money { adult: number; child: number; infant: number; }

/** An organiser's offer as a partner sees it: a brand and the partner price. Net price and organiser stay on the server. */
export interface Offer {
  id: string;
  brand: string;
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
  offers: Offer[]; // empty for visitors and for accounts that are not approved yet
}

export interface Catalogue {
  prices: boolean;
  sample: boolean;
  resorts: { slug: string; name: L10n }[];
  categories: { slug: string; name: L10n }[];
  tours: Tour[];
}

export type BookingStatus = "draft" | "pending_confirmation" | "confirmed" | "modified" | "completed" | "cancelled_by_partner" | "cancelled_by_organizer" | "no_show" | "disputed";
export type PaymentStatus = "unpaid" | "pending" | "paid" | "pay_on_tour" | "refunded" | "partially_refunded";
export type PaymentMethod = "pay_on_tour" | "bank_transfer";

export interface Booking {
  id: string;
  number: string;
  tourSlug: string;
  tourTitle: L10n;
  bring: L10n[];
  offerId: string;
  brand: string;
  date: string;
  pickupTime: string;
  adults: number;
  children: number;
  infants: number;
  leadName: string;
  phone: string;
  whatsapp: string;
  hotel: string; // name snapshot, also for hotels outside the list
  hotelId: string;
  room: string;
  touristLanguage: string;
  requests: string;
  status: BookingStatus;
  payment: PaymentStatus;
  paymentMethod: PaymentMethod;
  // snapshot, fixed at creation
  currency: "EUR";
  partnerTotal: number;
  pointsUsed: number;
  amountDue: number;
  cancellation: L10n;
  createdAt: string;
  voucherToken: string; // empty until the booking is confirmed
  canCancel: boolean;
}

export interface Quote { currency: "EUR"; subtotal: number; pointsUsed: number; total: number; pointsAvailable: number; pointsMax: number; }

export type PointsType = "referral_earn" | "manual_credit" | "redeem" | "reversal" | "refund_clawback" | "expiry" | "admin_adjust";
export type PointsStatus = "pending" | "active" | "used" | "cancelled" | "expired";
export interface PointsTx { id: string; date: string; type: PointsType; amount: number; status: PointsStatus; source: string; }
export interface PointsData {
  summary: { available: number; pending: number; used: number; cancelled: number };
  ledger: PointsTx[];
  rules: { earnPct: number; redeemCapPct: number; holdDays: number };
}

export interface Referral { name: string; registeredAt: string; status: "active" | "pending" | "restricted"; completed: number; points: number; }
export interface ReferralsData { code: string; invited: Referral[]; }

export type AccountStatus = "pending" | "active" | "info_requested" | "restricted" | "blocked" | "rejected";
export interface User {
  id: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  language: string;
  country: string;
  status: AccountStatus;
  isPartner: boolean;
  company: string;
  profession: string;
  region: string;
  referralCode: string;
  notifyChannels: string[];
}

export interface UserDoc { id: string; name: string; status: "new" | "accepted" | "rejected"; uploadedAt: string; }
export interface Ticket { id: number; subject: string; booking: string; message: string; answer: string; status: "open" | "answered" | "closed"; createdAt: string; }
export interface FeedItem { at: string; kind: "status" | "payment" | "points"; value: string; number: string; amount?: number; bookingId?: string; }

export interface VoucherCheck { number: string; tourTitle: L10n; date: string; pickupTime: string; adults: number; children: number; infants: number; status: BookingStatus; valid: boolean; }
export interface OrganizerBooking {
  state: "open" | "confirmed" | "declined" | "expired";
  number: string;
  tourTitle: L10n;
  date: string;
  brand?: string;
  pickupTime?: string;
  adults?: number;
  children?: number;
  infants?: number;
  leadName?: string;
  phone?: string;
  whatsapp?: string;
  hotel?: string;
  room?: string;
  district?: L10n | null;
  touristLanguage?: string;
  requests?: string;
  payment?: PaymentStatus;
  expiresAt?: string;
}
