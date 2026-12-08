import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import ReferralsView from "@/components/app/ReferralsView";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  return <ReferralsView d={getDict(locale)} locale={locale} />;
}
