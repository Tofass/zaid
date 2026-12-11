"use client";
import Link from "next/link";
import { useEffect } from "react";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { useAuth } from "@/lib/auth";
import DocumentsBlock from "./DocumentsBlock";
import LoadState from "./LoadState";

/** Where a new partner waits: the real status of the application, re-read from the server each time the page opens. */
export default function PendingView({ d, locale }: { d: Dict; locale: Locale }) {
  const a = d.auth;
  const { user, refresh, signOut } = useAuth();
  useEffect(() => { void refresh(); }, [refresh]);

  if (user === undefined) return <LoadState d={d} error={null} />;
  if (user === null) {
    return (
      <>
        <h1 className="page-title">{a.pendingTitle}</h1>
        <p className="lead">{a.pendingGuest}</p>
        <Link className="btn" href={`/${locale}/login`}>{a.submit}</Link>
      </>
    );
  }
  const status = user.status;
  const step = status === "active" ? 2 : 1;
  const waiting = status === "pending" || status === "info_requested";
  return (
    <>
      <h1 className="page-title">{a.statusTitle[status]}</h1>
      <p className="lead">{a.statusText[status]}</p>
      {(waiting || status === "active") && (
        <ol className="progress" aria-label={a.pendingTitle}>
          {a.pendingSteps.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={i < step ? "is-done" : i === step ? "is-now" : ""}>{s}</li>
          ))}
        </ol>
      )}
      {status === "active" && <Link className="btn" href={`/${locale}/app`}>{a.openCabinet}</Link>}
      {waiting && (
        <section className="app-section" aria-labelledby="pd">
          <h2 id="pd">{d.profile.documents}</h2>
          <DocumentsBlock d={d} />
        </section>
      )}
      <div className="actions">
        <Link className="btn btn--quiet" href={`/${locale}/tours`}>{d.nav.tours}</Link>
        <button className="btn btn--quiet" type="button" onClick={() => void signOut()}>{d.app.nav.logout}</button>
      </div>
    </>
  );
}
