import { live } from "@/lib/api";
import { fmtPhone } from "@/lib/format";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n";
import { brand } from "@/config/brand";
import s from "./SiteFooter.module.css";

export default function SiteFooter({ locale, d }: { locale: Locale; d: Dict }) {
  const p = `/${locale}`;
  const wa = brand.supportWhatsApp;
  return (
    <footer className={s.foot}>
      <div className={`container ${s.grid}`}>
        <p className={s.mark}>{brand.name}</p>
        <ul className={s.col}>
          <li><Link href={`${p}/tours`}>{d.nav.tours}</Link></li>
          <li><Link href={`${p}#how`}>{d.nav.how}</Link></li>
          <li><Link href={`${p}#points`}>{d.nav.points}</Link></li>
        </ul>
        <ul className={s.col}>
          <li><Link href={`${p}/register`}>{d.nav.apply}</Link></li>
          <li><Link href={`${p}/login`}>{d.nav.login}</Link></li>
        </ul>
        <div className={s.col}>
          <p className={s.label}>{d.footer.support}</p>
          {wa ? <a href={`https://wa.me/${wa}`}>WhatsApp {fmtPhone(wa)}</a> : <span className="fill">{d.footer.supportFill}</span>}
        </div>
      </div>
      <div className={`container ${s.base}`}>
        {!live && <p>{d.footer.demo}</p>}
        <p><a href="https://www.openstreetmap.org/copyright" rel="license">{d.footer.osm}</a></p>
        <p>© 2026 {brand.name}. {d.footer.rights}.</p>
      </div>
    </footer>
  );
}
