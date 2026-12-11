// The one door to the server. Every screen calls api(); nothing else knows the address or the token.
import type { Locale } from "@/i18n/config";

/** Empty means "the same host that serves this site", which is how the single-server setup runs. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "") + "/api";

const TOKEN_KEY = "kiyi.token";
let memoryToken: string | null = null; // when the browser blocks storage (private mode), the session lasts until reload

export const getToken = (): string | null => {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(TOKEN_KEY) ?? memoryToken; } catch { return memoryToken; }
};
export const setToken = (token: string | null) => {
  memoryToken = token;
  try { if (token) window.localStorage.setItem(TOKEN_KEY, token); else window.localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
};

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;
  constructor(status: number, code: string, detail: string, fields: Record<string, string> = {}) {
    super(detail);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
  /** The server could not be reached at all, as opposed to answering with an error. */
  get offline() { return this.status === 0; }
}

type Options = { method?: "GET" | "POST" | "PATCH"; body?: unknown; form?: FormData; locale?: Locale; anonymous?: boolean };

const listeners = new Set<() => void>();
/** Called when the server says the session is no longer valid, so the app can send the person to the login page. */
export const onSessionLost = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export async function api<T>(path: string, { method = "GET", body, form, locale, anonymous }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const lang = locale ?? (typeof document !== "undefined" ? document.documentElement.lang : "");
  if (lang) headers["Accept-Language"] = lang;
  const token = anonymous ? null : getToken();
  if (token) headers.Authorization = `Token ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError(0, "offline", "offline");
  }
  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  try { data = await res.json(); } catch { /* an HTML error page or an empty body */ }
  if (res.ok) return data as T;
  if (res.status === 401 && token) { setToken(null); listeners.forEach((fn) => fn()); }
  const e = (data ?? {}) as { code?: string; detail?: string; fields?: Record<string, string> };
  throw new ApiError(res.status, e.code ?? "error", e.detail ?? "", e.fields ?? {});
}
