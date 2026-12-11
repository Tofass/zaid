"use client";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { fmtDate } from "@/lib/format";
import type { UserDoc } from "@/lib/types";

/** The partner's documents: what is uploaded, its review status, and the upload button. Used in the profile and on the application page. */
export default function DocumentsBlock({ d }: { d: Dict }) {
  const pr = d.profile;
  const docs = useApi<UserDoc[]>("/me/documents/");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const tone = (s: UserDoc["status"]) => (s === "accepted" ? "status--ok" : s === "new" ? "status--wait" : "status--bad");

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    setBusy(true); setMsg("");
    try {
      const doc = await api<UserDoc>("/me/documents/", { method: "POST", form });
      docs.set([doc, ...(docs.data ?? [])]);
    } catch (x) {
      setMsg(x instanceof ApiError && !x.offline && x.message ? x.message : d.common.serverDown);
    }
    setBusy(false);
  };

  return (
    <>
      {docs.data?.length ? (
        <ul className="notes doc-list">
          {docs.data.map((x) => (
            <li key={x.id}><time dateTime={x.uploadedAt}>{fmtDate(x.uploadedAt)}</time>{x.name} <span className={`status ${tone(x.status)}`}>{pr.docStatus[x.status]}</span></li>
          ))}
        </ul>
      ) : (
        <p className="muted">{pr.noDocs}</p>
      )}
      <div className="actions">
        <input id="p-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" className="visually-hidden file-input" onChange={upload} disabled={busy} />
        <label className="btn btn--quiet" htmlFor="p-doc" aria-busy={busy || undefined}>{busy ? d.common.sending : pr.upload}</label>
        <p className="help help--error" aria-live="polite">{msg}</p>
      </div>
    </>
  );
}
