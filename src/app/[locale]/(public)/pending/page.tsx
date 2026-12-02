import Link from "next/link";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";

export default async function Pending({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <main id="main" className="container page auth auth--narrow">
      <p className="notice">{d.common.demoBanner}</p>
      <h1 className="page-title">{d.auth.pendingTitle}</h1>
      <p className="lead">{d.auth.pendingText}</p>
      <ol className="progress" aria-label={d.auth.pendingTitle}>
        {d.auth.pendingSteps.map((s, i) => (
          <li key={s} aria-current={i === 1 ? "step" : undefined} className={i === 0 ? "is-done" : i === 1 ? "is-now" : ""}>{s}</li>
        ))}
      </ol>
      <p className="muted">{d.auth.pendingDocs}</p>
      <Link className="btn btn--quiet" href={`/${locale}/tours`}>{d.nav.tours}</Link>
    </main>
  );
}
