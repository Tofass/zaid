"use client";
import type { Dict } from "@/i18n";
import type { ApiError } from "@/lib/api";

export const errText = (d: Dict, code: string | undefined) => (code && (d.errors as Record<string, string>)[code]) || d.errors.error;

export function Loading({ d }: { d: Dict }) {
  return <p className="muted" role="status">{d.common.loading}</p>;
}

export function LoadError({ d, error, retry }: { d: Dict; error: ApiError; retry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <h2 className="empty-title">{d.common.errorTitle}</h2>
      <p>{error.code === "network" ? d.errors.network : errText(d, error.code)}</p>
      {retry && <button className="btn btn--quiet" type="button" onClick={retry}>{d.common.retry}</button>}
    </div>
  );
}
