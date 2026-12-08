"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { resendVerification, logout } from "@/lib/data";
import { live } from "@/lib/api";
import { useMe } from "./Session";

export function AppUser({ d, locale }: { d: Dict; locale: Locale }) {
  const { me } = useMe();
  const router = useRouter();
  return (
    <>
      <span className="app-user">{me.firstName} {me.lastName}</span>
      <button type="button" className="btn btn--quiet btn--sm" onClick={async () => { await logout(); router.replace(`/${locale}/`); }}>{d.x.logout}</button>
    </>
  );
}

export function VerifyBanner({ d }: { d: Dict }) {
  const { me } = useMe();
  const [sent, setSent] = useState(false);
  if (!live || me.emailVerified) return null;
  return (
    <div className="demo-strip">
      <p className="container">
        {d.x.verifyBanner} {me.email}.{" "}
        {sent ? d.x.resent : <button type="button" className="link" onClick={() => resendVerification().then(() => setSent(true), () => setSent(true))}>{d.x.resend}</button>}
      </p>
    </div>
  );
}
