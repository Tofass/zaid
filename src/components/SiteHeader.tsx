import Link from "next/link";
import { Suspense } from "react";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { brand } from "@/config/brand";
import LangSwitch from "./LangSwitch";
import s from "./SiteHeader.module.css";

export default function SiteHeader({ locale, d }: { locale: Locale; d: Dict }) {
  const p = `/${locale}`;
  return (
    <header className={s.bar}>
      <a className="skip" href="#main">{d.nav.skip}</a>
      <div className={`container ${s.inner}`}>
        <Link href={p} className={s.wordmark} aria-label={`${brand.name}, ${d.meta.title}`}>{brand.name}</Link>
        <nav className={s.links} aria-label={d.nav.menu}>
          <Link href={`${p}/tours`}>{d.nav.tours}</Link>
          <Link href={`${p}#how`}>{d.nav.how}</Link>
          <Link href={`${p}#points`}>{d.nav.points}</Link>
        </nav>
        <div className={s.end}>
          <Suspense fallback={null}><LangSwitch locale={locale} label={d.nav.language} /></Suspense>
          <Link href={`${p}/login`} className={s.login}>{d.nav.login}</Link>
          <Link href={`${p}/register`} className="btn btn--quiet btn--sm">{d.nav.apply}</Link>
        </div>
      </div>
    </header>
  );
}
