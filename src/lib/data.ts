// Every screen gets its data here. With an API (NEXT_PUBLIC_API_URL) it calls the server; without one it serves
// the demo data from lib/mock and refuses writes with NOT_CONNECTED, so the static demo keeps working.
import { api, ApiError, live, NOT_CONNECTED, token } from "./api";
import * as mock from "./mock/data";
import type { Booking, Hotel, Me, PointsSummary, PointsTx, Referral, Ticket, Tour } from "./types";

const demoMe: Me = {
  id: "demo", email: mock.partner.email, emailVerified: true, phone: mock.partner.phone, firstName: mock.partner.firstName, lastName: mock.partner.lastName,
  language: "ru", country: "Türkiye", status: "active", statusNote: "", isStaff: false,
  partner: { region: "kemer", company: mock.partner.company, profession: "guide", referralCode: mock.partner.referralCode },
};

const demoSummary = (): PointsSummary => {
  const s = mock.pointsSummary(mock.pointsLedger);
  return { available: s.available, pending: s.pending, earned: s.available + s.used, used: s.used };
};

const notConnected = () => Promise.reject(new ApiError(0, NOT_CONNECTED));

// auth --------------------------------------------------------------------
export interface AuthOk { token: string; me: Me }
export async function login(email: string, password: string): Promise<Me> {
  const r = await api<AuthOk>("/api/auth/login", { body: { email, password } });
  token.set(r.token);
  return r.me;
}
export async function register(body: Record<string, unknown>): Promise<Me> {
  const r = await api<AuthOk>("/api/auth/register", { body });
  token.set(r.token);
  return r.me;
}
export async function logout() {
  if (live && token.get()) await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  if (live) token.clear();
}
export const getMe = (): Promise<Me | null> => (live ? (token.get() ? api<Me>("/api/me").catch((e) => (e instanceof ApiError && e.status === 401 ? null : Promise.reject(e))) : Promise.resolve(null)) : Promise.resolve(demoMe));
export const updateMe = (body: Record<string, unknown>) => (live ? api<Me>("/api/me", { method: "PATCH", body }) : notConnected());
export const verifyEmail = (t: string) => api<{ ok: true }>("/api/auth/verify-email", { body: { token: t } });
export const resendVerification = () => api<{ ok: true }>("/api/auth/resend-verification", { method: "POST" });
export const requestReset = (email: string) => api<{ ok: true }>("/api/auth/password-reset", { body: { email } });
export async function confirmReset(t: string, password: string): Promise<Me> {
  const r = await api<AuthOk>("/api/auth/password-reset/confirm", { body: { token: t, password } });
  token.set(r.token);
  return r.me;
}

// catalogue ---------------------------------------------------------------
const publicTour = (t: Tour): Tour => ({ ...t, offers: [] });
export const getTours = (partner: boolean): Promise<Tour[]> =>
  live ? api<Tour[]>(partner ? "/api/partner/tours" : "/api/tours") : Promise.resolve(partner ? mock.tours : mock.tours.map(publicTour));
export const getTour = (slug: string, partner: boolean): Promise<Tour | null> =>
  live
    ? api<Tour>(`/api/${partner ? "partner/" : ""}tours/${encodeURIComponent(slug)}`).catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e)))
    : Promise.resolve(((t) => (t ? (partner ? t : publicTour(t)) : null))(mock.getTour(slug)));
export async function findOffer(offerId: string) {
  for (const t of await getTours(true)) {
    const offer = t.offers.find((o) => o.id === offerId);
    if (offer) return { tour: t, offer };
  }
  return null;
}
const hotelCache = new Map<string, Promise<Hotel[]>>();
export function getHotelsLive(resort: string): Promise<Hotel[]> {
  if (!hotelCache.has(resort)) hotelCache.set(resort, api<Hotel[]>(`/api/hotels?resort=${encodeURIComponent(resort)}`));
  return hotelCache.get(resort)!;
}

// bookings ----------------------------------------------------------------
export const getBookings = (): Promise<Booking[]> => (live ? api<Booking[]>("/api/bookings") : Promise.resolve(mock.bookings));
export const getBooking = (id: string): Promise<Booking | null> =>
  live ? api<Booking>(`/api/bookings/${encodeURIComponent(id)}`).catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))) : Promise.resolve(mock.getBooking(id) ?? null);
export const createBooking = (body: Record<string, unknown>) => (live ? api<Booking>("/api/bookings", { body }) : notConnected());
export const cancelBooking = (id: string, reason: string) => (live ? api<Booking>(`/api/bookings/${encodeURIComponent(id)}/cancel`, { body: { reason } }) : notConnected());
export const getLimits = (): Promise<{ maxSharePct: number }> => (live ? api("/api/bookings/limits") : Promise.resolve({ maxSharePct: 50 }));

// Points, referrals, support --------------------------------------------
export const getPoints = (): Promise<{ summary: PointsSummary; ledger: PointsTx[] }> =>
  live ? api("/api/points") : Promise.resolve({ summary: demoSummary(), ledger: mock.pointsLedger });
export const getReferrals = (): Promise<{ code: string; referrals: Referral[] }> =>
  live ? api("/api/referrals") : Promise.resolve({ code: mock.partner.referralCode, referrals: mock.referrals });
export const getTickets = (): Promise<Ticket[]> => (live ? api<Ticket[]>("/api/support/tickets") : Promise.resolve([]));
export const createTicket = (body: { topic: string; message: string; booking?: string }) => (live ? api<Ticket>("/api/support/tickets", { body }) : notConnected());
