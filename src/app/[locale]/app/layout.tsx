import Link from "next/link";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import { brand } from "@/config/brand";
import { partner } from "@/lib/mock/data";
import AppNav from "@/components/AppNav";
import LangSwitch from "@/components/LangSwitch";

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const b = `/${locale}/app`;
  const n = d.app.nav;
  return (
    <>
      <a className="skip" href="#main">{d.nav.skip}</a>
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
            <span className="app-user">{partner.firstName} {partner.lastName}</span>
            <Suspense fallback={null}><LangSwitch locale={locale} label={d.nav.language} /></Suspense>
            <Link href={`/${locale}`} className="btn btn--quiet btn--sm">{n.logout}</Link>
          </div>
        </div>
      </header>
      <div className="demo-strip"><p className="container">{d.common.demoBanner}</p></div>
      <main id="main" className="container app-main">{children}</main>
    </>
  );
}
