"use client";
import type { Dict } from "@/i18n";
import type { ApiError } from "@/lib/api";

/** What a screen shows while its data is loading, or when the server did not answer. */
export default function LoadState({ d, error, reload }: { d: Dict; error: ApiError | null; reload?: () => void }) {
  if (error) {
    return (
      <div className="empty" role="alert">
        <h2 className="empty-title">{d.common.errorTitle}</h2>
        <p>{error.offline || !error.message ? d.common.serverDown : error.message}</p>
        {reload && <button className="btn btn--quiet" type="button" onClick={reload}>{d.common.retry}</button>}
      </div>
    );
  }
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="visually-hidden">{d.common.loading}</span>
      <div className="skel-rows"><span className="skel" /><span className="skel" /><span className="skel" /></div>
    </div>
  );
}
