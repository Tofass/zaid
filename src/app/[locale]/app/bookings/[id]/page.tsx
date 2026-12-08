import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { isLocale, locales, tx } from "@/i18n/config";
import { getDict } from "@/i18n";
import { brand } from "@/config/brand";
import { bookings, findOffer, getBooking, getTour } from "@/lib/mock/data";
import { fmtDate, fmtPhone, guests, paymentTone, statusTone } from "@/lib/format";
import VoucherActions from "@/components/VoucherActions";

export function generateStaticParams() {
  return locales.flatMap((locale) => bookings.map((b) => ({ locale, id: b.id })));
}

export default async function Voucher({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params;
  const locale = isLocale(raw) ? raw : "ru";
  const d = getDict(locale);
  const x = getBooking(id);
  if (!x) notFound();
  const t = getTour(x.tourSlug)!;
  const offer = findOffer(x.offerId)?.offer;
  const v = d.voucher;
  // The QR carries only a random public link; the check page shows the booking, never raw personal data.
  const qr = await QRCode.toString(`https://${brand.domain}/v/${x.number}`, { type: "svg", margin: 0 });
  const title = tx(t.title, locale);
  const share = `${v.title} ${x.number}\n${title}\n${v.date}: ${fmtDate(x.date)}, ${v.pickup}: ${x.pickupTime}\n${v.hotel}: ${x.hotel}`;
  const support = brand.supportWhatsApp;

  return (
    <div className="voucher-page">
      <nav className="crumbs no-print" aria-label="breadcrumbs"><Link className="link" href={`/${locale}/app/bookings`}>{d.bookings.title}</Link> / {x.number}</nav>
      <div className="app-head no-print">
        <h1 className="app-title">{v.title}</h1>
        <span className={`status ${statusTone(x.status)}`}>{d.status[x.status]}</span>
      </div>

      <article className="v-card" aria-label={`${v.title} ${x.number}`}>
        <div className="v-top">
          <strong>{brand.name}</strong>
          <span className="num">{v.number}: {x.number}</span>
        </div>
        <h2 className="v-title">{title}</h2>
        <dl className="v-grid">
          <div><dt>{v.date}</dt><dd>{fmtDate(x.date)}</dd></div>
          <div><dt>{v.pickup}</dt><dd>{x.pickupTime}</dd></div>
          <div><dt>{v.hotel}</dt><dd>{x.hotel}{x.room ? `, ${x.room}` : ""}</dd></div>
          <div><dt>{v.tourist}</dt><dd>{x.leadName}</dd></div>
          <div><dt>{d.common.adults}</dt><dd>{x.adults}</dd></div>
          <div><dt>{d.common.children}</dt><dd>{x.children}</dd></div>
          <div><dt>{d.common.infants}</dt><dd>{x.infants}</dd></div>
          <div><dt>{v.payment}</dt><dd><span className={`status ${paymentTone(x.payment)}`}>{d.payment[x.payment]}</span></dd></div>
          <div><dt>{d.tour.offerBrand}</dt><dd>{offer?.brand}</dd></div>
        </dl>
        <div className="v-foot">
          <div style={{ display: "grid", gap: "var(--space-sm)" }}>
            <p><strong>{v.bring}:</strong> {t.bring.map((b) => tx(b, locale)).join(", ")}</p>
            <p>{v.note}</p>
            <p>{v.support}: {support ? fmtPhone(support) : <span className="fill">{d.support.contactFill}</span>}</p>
            <p className="muted">{d.voucher.guests}: {guests(x.adults, x.children, x.infants)}, {d.booking.total}: {x.amountDue} {d.common.eur}</p>
          </div>
          <span className="v-qr" role="img" aria-label={`QR ${x.number}`} dangerouslySetInnerHTML={{ __html: qr }} />
        </div>
      </article>

      <div style={{ marginTop: "var(--space-xl)" }}>
        <VoucherActions d={d} shareText={share} phone={x.phone} />
      </div>
    </div>
  );
}
