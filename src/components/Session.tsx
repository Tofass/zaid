"use client";
import { createContext, useContext, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { Me } from "@/lib/types";
import { getMe } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { Loading, LoadError } from "./Load";

const Ctx = createContext<{ me: Me; reload: () => void } | null>(null);

export const useMe = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMe outside <Session>");
  return v;
};

/** Guards the partner account: no session → login; not approved → the status page. */
export default function Session({ d, locale, children }: { d: Dict; locale: Locale; children: React.ReactNode }) {
  const me = useLoad(getMe);
  const router = useRouter();
  const path = usePathname() ?? "";
  const out = !me.loading && !me.error && !me.data;
  const notApproved = me.data && me.data.status !== "active";
  useEffect(() => {
    if (out) router.replace(`/${locale}/login/?next=${encodeURIComponent(path)}`);
    else if (notApproved) router.replace(`/${locale}/pending/`);
  }, [out, notApproved, locale, path, router]);
  if (me.error) return <LoadError d={d} error={me.error} retry={me.reload} />;
  if (!me.data || notApproved) return <Loading d={d} />;
  return <Ctx.Provider value={{ me: me.data, reload: me.reload }}>{children}</Ctx.Provider>;
}
