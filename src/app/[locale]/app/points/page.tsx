import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import PointsView from "@/components/app/PointsView";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  return <PointsView d={getDict(locale)} />;
}
