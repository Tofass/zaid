"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, getToken } from "@/lib/api";
import type { Catalogue } from "@/lib/types";

// Answers are remembered per session, so moving between screens does not reload the catalogue every time.
// The cache is dropped on login and logout: what a visitor sees and what a partner sees differ.
const cache = new Map<string, unknown>();
export const clearCache = () => cache.clear();

type State<T> = { data: T | undefined; error: ApiError | null; loading: boolean; reload: () => void; set: (data: T) => void };

/** Loads `path` (null = wait). `keep` remembers the answer for the session. */
export function useApi<T>(path: string | null, { keep = false, anonymous = false }: { keep?: boolean; anonymous?: boolean } = {}): State<T> {
  const key = path ? `${anonymous ? "" : getToken() ?? ""}|${path}` : "";
  const [state, setState] = useState<{ key: string; data: T | undefined; error: ApiError | null }>(() => ({ key, data: keep && key ? (cache.get(key) as T | undefined) : undefined, error: null }));
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (!path) return;
    let live = true;
    const cached = keep ? (cache.get(key) as T | undefined) : undefined;
    setState({ key, data: cached, error: null });
    if (cached !== undefined && turn === 0) return;
    api<T>(path, { anonymous }).then(
      (data) => { if (keep) cache.set(key, data); if (live) setState({ key, data, error: null }); },
      (e) => { if (live) setState({ key, data: undefined, error: e instanceof ApiError ? e : new ApiError(0, "offline", "offline") }); },
    );
    return () => { live = false; };
  }, [path, key, keep, anonymous, turn]);

  const reload = useCallback(() => { cache.delete(key); setTurn((n) => n + 1); }, [key]);
  const set = useCallback((data: T) => { if (keep) cache.set(key, data); setState({ key, data, error: null }); }, [key, keep]);
  const fresh = state.key === key;
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : null, loading: !!path && (!fresh || (state.data === undefined && !state.error)), reload, set };
}

export const useCatalogue = () => useApi<Catalogue>("/catalog/", { keep: true });
