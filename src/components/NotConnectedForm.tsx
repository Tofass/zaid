"use client";
import { useState } from "react";

/** A form whose endpoint does not exist yet: says so plainly and never shows a success state. */
export default function NotConnectedForm({ children, submit, notice, className }: { children: React.ReactNode; submit: string; notice: string; className?: string }) {
  const [msg, setMsg] = useState("");
  return (
    <form className={className} data-endpoint="" noValidate onSubmit={(e) => { e.preventDefault(); setMsg(notice); }}>
      {children}
      <div className="actions" style={{ marginTop: "var(--space-md)" }}>
        <button className="btn" type="submit">{submit}</button>
        <p className="help" aria-live="polite">{msg}</p>
      </div>
    </form>
  );
}
