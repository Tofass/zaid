// HTTP client for the EL-ZA Tours API (backend/). The site is static; it talks to the API from the browser
// with a Bearer token kept in localStorage. NEXT_PUBLIC_API_URL empty = no server yet: the data layer
// (lib/data.ts) then serves the demo data and forms say that nothing was sent.

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
export const live = API_URL !== "";

const TOKEN_KEY = "elzatours.token";

export const token = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => window.localStorage.setItem(TOKEN_KEY, t),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
};

/** Error from the API: `code` is a machine code ("bad_credentials", "points_over_limit"), `fields` maps form fields to codes. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, public fields: Record<string, string> = {}) {
    super(code);
  }
}

/** Thrown in demo mode by anything that would write: forms show "nothing was sent". */
export const NOT_CONNECTED = "not_connected";

export async function api<T>(path: string, init: { method?: string; body?: unknown; lang?: string } = {}): Promise<T> {
  if (!live) throw new ApiError(0, NOT_CONNECTED);
  const headers: Record<string, string> = { Accept: "application/json" };
  const t = token.get();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.lang) headers["Accept-Language"] = init.lang;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { cache: "no-store", method: init.method ?? (init.body !== undefined ? "POST" : "GET"), headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined });
  } catch {
    throw new ApiError(0, "network");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as T;
  if (res.status === 401) token.clear();
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(data ?? {})) if (Array.isArray(v) && typeof v[0] === "string") fields[k] = v[0];
  const code = typeof data?.error === "string" ? data.error : typeof data?.detail === "string" ? (res.status === 429 ? "too_many" : res.status === 403 ? "forbidden" : "error") : Object.keys(fields).length ? "invalid" : "error";
  if (typeof data?.field === "string") fields[data.field] = code;
  throw new ApiError(res.status, code, fields);
}
