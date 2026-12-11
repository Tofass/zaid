"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, onSessionLost, setToken } from "@/lib/api";
import { clearCache } from "@/lib/useApi";
import type { User } from "@/lib/types";

type Auth = {
  /** undefined while the session is being checked, null when nobody is logged in. */
  user: User | null | undefined;
  signIn: (token: string, user: User) => void;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
  refresh: () => Promise<User | null>;
};

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null | undefined>(undefined);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUserState(null); return null; }
    try {
      const me = await api<User>("/me/");
      setUserState(me);
      return me;
    } catch {
      // A rejected token was already cleared by api(); a network failure keeps the token for the next try.
      setUserState(null);
      return null;
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => onSessionLost(() => { clearCache(); setUserState(null); }), []);

  const value = useMemo<Auth>(() => ({
    user,
    refresh,
    setUser: setUserState,
    signIn: (token, u) => { setToken(token); clearCache(); setUserState(u); },
    signOut: async () => {
      try { await api("/auth/logout/", { method: "POST" }); } catch { /* the local session ends either way */ }
      setToken(null);
      clearCache();
      setUserState(null);
    },
  }), [user, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}

export const isApproved = (u: User | null | undefined): u is User => !!u && u.isPartner && u.status === "active";
