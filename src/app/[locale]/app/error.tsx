"use client";
import { useParams } from "next/navigation";
import { getDict } from "@/i18n";
import { isLocale } from "@/i18n/config";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  const p = useParams<{ locale: string }>();
  const d = getDict(p?.locale && isLocale(p.locale) ? p.locale : "ru");
  return (
    <div className="empty" role="alert">
      <h1 className="empty-title">{d.common.errorTitle}</h1>
      <p>{d.common.errorText}</p>
      <button className="btn btn--quiet" type="button" onClick={reset}>{d.common.retry}</button>
    </div>
  );
}
