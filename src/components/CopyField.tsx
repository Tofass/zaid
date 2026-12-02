"use client";
import { useState } from "react";

export default function CopyField({ id, label, value, copy, copied }: { id: string; label: string; value: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="copy-row">
        <input id={id} className="input" value={value} readOnly onFocus={(e) => e.currentTarget.select()} />
        <button
          className="btn btn--quiet"
          type="button"
          onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1600); } catch { setDone(false); } }}
        >
          {done ? copied : copy}
        </button>
      </div>
      <p className="help" aria-live="polite">{done ? copied : ""}</p>
    </div>
  );
}
