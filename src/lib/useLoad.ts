"use client";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "./api";

export type Load<T> = { data: T | undefined; error: ApiError | null; loading: boolean; reload: () => void };

/** Runs `fn` on mount, whenever `key` changes and on `reload()`. A newer run always wins over an older one. */
export function useLoad<T>(fn: () => Promise<T>, key: string = ""): Load<T> {
  const [state, setState] = useState<{ data: T | undefined; error: ApiError | null; loading: boolean }>({ data: undefined, error: null, loading: true });
  const [n, setN] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let off = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fnRef.current().then(
      (data) => { if (!off) setState({ data, error: null, loading: false }); },
      (e) => { if (!off) setState({ data: undefined, error: e instanceof ApiError ? e : new ApiError(0, "error"), loading: false }); },
    );
    return () => { off = true; };
  }, [key, n]);
  return { ...state, reload: () => setN((x) => x + 1) };
}
