import Link from "next/link";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { brand } from "@/config/brand";
import { live } from "@/lib/api";
import AppNav from "@/components/AppNav";
import LangSwitch from "@/components/LangSwitch";
import Session from "@/components/Session";
import { AppUser, VerifyBanner } from "@/components/AppUser";

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const b = `/${locale}/app`;
  const n = d.app.nav;
  return (
    <>
      <a className="skip" href="#main">{d.nav.skip}</a>
      <Session d={d} locale={locale}>
        <header className="app-top">
          <div className="container app-top__row">
            <Link href={b} className="app-mark" aria-label={brand.name}>{brand.name}</Link>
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
              <AppUser d={d} locale={locale} />
              <Suspense fallback={null}><LangSwitch locale={locale} label={d.nav.language} /></Suspense>
            </div>
          </div>
        </header>
        {!live && <div className="demo-strip"><p className="container">{d.common.demoBanner}</p></div>}
        <VerifyBanner d={d} />
        <main id="main" className="container app-main">{children}</main>
      </Session>
    </>
  );
}
