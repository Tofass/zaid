import Link from "next/link";
import { isLocale, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { resorts } from "@/lib/mock/data";
import RegisterForm from "@/components/RegisterForm";

export default async function Register({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ref?: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const { ref } = await searchParams;
  return (
    <main id="main" className="container page auth">
      <div className="auth-head">
        <h1 className="page-title">{d.auth.registerTitle}</h1>
        <p className="lead">{d.auth.registerLede}</p>
        <p className="muted">{d.auth.haveAccount} <Link className="link" href={`/${locale}/login`}>{d.auth.submit}</Link></p>
      </div>
      <RegisterForm d={d} locale={locale} regions={resorts.map((r) => ({ slug: r.slug, name: tx(r.name, locale) }))} refCode={(ref ?? "").slice(0, 32)} />
    </main>
  );
}
