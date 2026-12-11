import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import AppShell from "@/components/AppShell";

export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  return <AppShell d={getDict(locale)} locale={locale}>{children}</AppShell>;
}
