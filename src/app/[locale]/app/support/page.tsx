import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import SupportView from "@/components/SupportView";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  return <SupportView d={d} />;
}
