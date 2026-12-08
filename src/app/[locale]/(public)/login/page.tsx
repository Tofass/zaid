import Link from "next/link";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import LoginForm from "@/components/LoginForm";

export default async function Login({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <main id="main" className="container page auth auth--narrow">
      <h1 className="page-title">{d.auth.loginTitle}</h1>
      <Suspense fallback={null}><LoginForm d={d} locale={locale} /></Suspense>
      <p className="muted">{d.auth.noAccount} <Link className="link" href={`/${locale}/register`}>{d.nav.apply}</Link></p>
    </main>
  );
}
