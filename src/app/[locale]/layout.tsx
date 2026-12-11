import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { isLocale, locales } from "@/i18n/config";
import { getDict } from "@/i18n";
import { AuthProvider } from "@/lib/auth";
import { brand } from "@/config/brand";
import "@/styles/site.css";
import "@/styles/pages.css";

// The font ships with the site (src/fonts, SIL OFL) so a build never depends on reaching Google Fonts.
const onest = localFont({ src: "../../fonts/Onest.woff2", weight: "400 700", display: "swap", variable: "--font-onest" });

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDict(locale);
  return { title: `${brand.name}: ${d.meta.title}`, description: d.meta.description };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} className={onest.variable}>
      <body><AuthProvider>{children}</AuthProvider></body>
    </html>
  );
}
