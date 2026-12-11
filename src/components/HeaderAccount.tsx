"use client";
import Link from "next/link";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { isApproved, useAuth } from "@/lib/auth";

/** The right end of the public header: login and apply for visitors, a way into the account for partners. */
export default function HeaderAccount({ locale, d, loginClass, applyClass }: { locale: Locale; d: Dict; loginClass: string; applyClass: string }) {
  const { user } = useAuth();
  const p = `/${locale}`;
  if (user) return <Link href={isApproved(user) ? `${p}/app` : `${p}/pending`} className="btn btn--quiet btn--sm">{d.nav.account}</Link>;
  return (
    <>
      <Link href={`${p}/login`} className={loginClass}>{d.nav.login}</Link>
      <Link href={`${p}/register`} className={`btn btn--quiet btn--sm ${applyClass}`}>{d.nav.apply}</Link>
    </>
  );
}
