"use client";
import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import Logo from "./Logo";
import { brand } from "@/config/brand";
import { isApproved, useAuth } from "@/lib/auth";
import AppNav from "./AppNav";
import LangSwitch from "./LangSwitch";
import LoadState from "./LoadState";

/** The partner account frame. It also guards the door: visitors go to the login page, unapproved accounts to their status page. */
export default function AppShell({ d, locale, children }: { d: Dict; locale: Locale; children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const b = `/${locale}/app`;
  const n = d.app.nav;
  const ok = isApproved(user);

  useEffect(() => {
    if (user === null) router.replace(`/${locale}/login`);
    else if (user && !ok) router.replace(`/${locale}/pending`);
  }, [user, ok, locale, router]);

  return (
    <>
      <a className="skip" href="#main">{d.nav.skip}</a>
      <header className="app-top">
        <div className="container app-top__row">
          <Link href={b} className="app-mark" aria-label={brand.name}><Logo /></Link>
          <AppNav
            label={d.nav.menu}
            items={[
              { href: b, label: n.dashboard, exact: true },
              { href: `${b}/tours`, label: n.tours },
              { href: `${b}/bookings`, label: n.bookings },
              { href: `${b}/points`, label: n.points },
              { href: `${b}/referrals`, label: n.referrals },
              { href: `${b}/profile`, label: n.profile },
              { href: `${b}/support`, label: n.support },
            ]}
          />
          <div className="app-end">
            {ok && <span className="app-user">{user.firstName} {user.lastName}</span>}
            <Suspense fallback={null}><LangSwitch locale={locale} label={d.nav.language} /></Suspense>
            <button className="btn btn--quiet btn--sm" type="button" onClick={() => void signOut()}>{n.logout}</button>
          </div>
        </div>
      </header>
      <main id="main" className="container app-main">{ok ? children : <LoadState d={d} error={null} />}</main>
    </>
  );
}
