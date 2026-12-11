import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n";
import PendingView from "@/components/PendingView";

export default async function Pending({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  return (
    <main id="main" className="container page auth auth--narrow">
      <PendingView d={getDict(locale)} locale={locale} />
    </main>
  );
}
