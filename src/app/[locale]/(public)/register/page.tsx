import Link from "next/link";
import { Suspense } from "react";
import { isLocale, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { resorts } from "@/config/taxonomy";
import RegisterForm from "@/components/RegisterForm";

export default async function Register({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return (
    <main id="main" className="container page auth">
      <div className="auth-head">
        <h1 className="page-title">{d.auth.registerTitle}</h1>
        <p className="lead">{d.auth.registerLede}</p>
        <p className="muted">{d.auth.haveAccount} <Link className="link" href={`/${locale}/login`}>{d.auth.submit}</Link></p>
      </div>
      <Suspense fallback={null}><RegisterForm d={d} locale={locale} regions={resorts.map((r) => ({ slug: r.slug, name: tx(r.name, locale) }))} /></Suspense>
    </main>
  );
}
