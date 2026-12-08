"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { brand } from "@/config/brand";
import { live } from "@/lib/api";
import { getMe, logout } from "@/lib/data";
import { useLoad } from "@/lib/useLoad";
import { Loading } from "./Load";

/** Where a partner lands until the account is approved; shows the real status and what the manager wrote. */
export default function PendingView({ d, locale }: { d: Dict; locale: Locale }) {
  const me = useLoad(getMe);
  const router = useRouter();
  if (live && me.loading) return <Loading d={d} />;
  const st = live ? me.data?.status ?? null : "pending";
  if (live && !me.data) {
    return (
      <>
        <h1 className="page-title">{d.auth.pendingTitle}</h1>
        <Link className="btn" href={`/${locale}/login/`}>{d.auth.submit}</Link>
      </>
    );
  }
  const step = st === "active" ? 2 : 1;
  const text = st && st !== "pending" && st !== "active" ? (d.x.statusText as Record<string, string>)[st] : d.auth.pendingText;
  return (
    <>
      <h1 className="page-title">{st ? d.x.statusTitle[st] : d.auth.pendingTitle}</h1>
      <p className="lead">{text}</p>
      {me.data?.statusNote && <p className="notice">{me.data.statusNote}</p>}
      <ol className="progress" aria-label={d.auth.pendingTitle}>
        {d.auth.pendingSteps.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={i < step || st === "active" ? "is-done" : i === step ? "is-now" : ""}>{s}</li>
        ))}
      </ol>
      <p className="muted">{d.auth.pendingDocs}</p>
      <div className="actions">
        {st === "active" ? <Link className="btn" href={`/${locale}/app/`}>{d.x.openAccount}</Link> : <Link className="btn btn--quiet" href={`/${locale}/tours`}>{d.nav.tours}</Link>}
        {st !== "active" && brand.supportWhatsApp && <a className="btn btn--quiet" href={`https://wa.me/${brand.supportWhatsApp}`} target="_blank" rel="noopener noreferrer">{d.support.whatsapp}</a>}
        {live && <button type="button" className="link" onClick={async () => { await logout(); router.replace(`/${locale}/`); }}>{d.x.logout}</button>}
      </div>
    </>
  );
}
