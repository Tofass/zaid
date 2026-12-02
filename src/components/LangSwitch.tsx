"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { locales, type Locale } from "@/i18n/config";

export default function LangSwitch({ locale, label }: { locale: Locale; label: string }) {
  const path = usePathname() ?? `/${locale}`;
  const qs = useSearchParams()?.toString();
  const rest = path.split("/").slice(2).join("/");
  return (
    <nav className="lang" aria-label={label}>
      {locales.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest ? `/${rest}` : ""}${qs ? `?${qs}` : ""}`}
          hrefLang={l}
          aria-current={l === locale ? "true" : undefined}
          onClick={() => { document.cookie = `locale=${l}; path=/; max-age=31536000; samesite=lax`; }}
        >
          {l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
