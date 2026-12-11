"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict } from "@/i18n";
import { locales, localeNames, tx, type Locale } from "@/i18n/config";
import { getDistricts, hasHotelList } from "@/lib/geo";
import { api, ApiError } from "@/lib/api";
import { isoDate } from "@/lib/format";
import type { Booking, Offer, PaymentMethod, Quote, Tour } from "@/lib/types";
import HotelCombobox, { type HotelValue } from "./HotelCombobox";

type Props = { d: Dict; locale: Locale; base: string; tour: Tour; offer: Offer };

const METHODS: PaymentMethod[] = ["pay_on_tour", "bank_transfer"];

/** Two steps: the data, then a review. The total shown on the review is the server's own quote, and the server computes it again when the booking is created. */
export default function BookingForm({ d, locale, base, tour, offer }: Props) {
  const bk = d.booking;
  const router = useRouter();
  const resort = tour.resort;
  const days = tour.days;
  const price = offer.partnerPrice;
  const tourTitle = tx(tour.title, locale);
  const brand = offer.brand;
  const cancellation = tx(offer.cancellation, locale);
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [minDate, setMinDate] = useState("");
  useEffect(() => setMinDate(isoDate(new Date())), []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [v, setV] = useState({ date: "", adults: 2, children: 0, infants: 0, leadName: "", phone: "", whatsapp: "", hotel: "", hotelId: "", district: "", hotelManual: false, room: "", language: "ru", requests: "", points: false, pay: "0" });

  // The server prices the booking: how many Points it can take depends on numbers a partner never sees.
  useEffect(() => {
    if (v.adults < 1) return;
    let live = true;
    const timer = setTimeout(() => {
      api<Quote>("/bookings/quote/", { method: "POST", body: { offer: offer.id, adults: v.adults, children: v.children, infants: v.infants, usePoints: v.points } })
        .then((q) => { if (live) setQuote(q); }, () => { if (live) setQuote(null); });
    }, 200);
    return () => { live = false; clearTimeout(timer); };
  }, [offer.id, v.adults, v.children, v.infants, v.points]);

  const subtotal = v.adults * price.adult + v.children * price.child + v.infants * price.infant;
  const pointsAvailable = quote?.pointsAvailable ?? 0;
  const pointsUsed = v.points ? quote?.pointsUsed ?? 0 : 0;
  const total = subtotal - pointsUsed;

  const submit = async () => {
    setBusy(true); setFail("");
    try {
      const made = await api<Booking>("/bookings/", {
        method: "POST",
        body: {
          offer: offer.id, date: v.date, adults: v.adults, children: v.children, infants: v.infants, usePoints: v.points,
          leadName: v.leadName, phone: v.phone, whatsapp: v.whatsapp, hotel: v.hotel, hotelId: v.hotelManual ? "" : v.hotelId,
          room: v.room, touristLanguage: v.language, requests: v.requests, paymentMethod: METHODS[Number(v.pay)] ?? METHODS[0],
        },
      });
      router.push(`${base}/bookings/view?id=${made.id}`);
    } catch (x) {
      setBusy(false);
      const fields = x instanceof ApiError ? x.fields : {};
      const known = Object.fromEntries(Object.entries(fields).filter(([k]) => ["date", "adults", "leadName", "phone", "hotel"].includes(k)));
      if (Object.keys(known).length) { setErrors(known); setStep(1); return; }
      setFail(x instanceof ApiError && !x.offline && x.message ? x.message : d.common.serverDown);
    }
  };
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const t = e.target as HTMLInputElement;
    setV((s) => ({ ...s, [k]: t.type === "checkbox" ? t.checked : t.type === "number" ? Math.max(0, Number(t.value) || 0) : t.value }));
  };

  const listed = hasHotelList(resort);
  const hotelValue: HotelValue = { hotel: v.hotel, hotelId: v.hotelId, district: v.district, manual: v.hotelManual };
  const setHotel = (h: HotelValue) => setV((s) => ({ ...s, hotel: h.hotel, hotelId: h.hotelId, district: h.district, hotelManual: h.manual }));
  const districtName = (id: string) => { const x = getDistricts(resort).find((y) => y.id === id); return x ? tx(x.name, locale) : ""; };

  const validate = () => {
    const err: Record<string, string> = {};
    if (!v.date || v.date < minDate || !days.includes(new Date(v.date + "T12:00:00").getDay())) err.date = bk.errDate;
    if (v.adults < 1) err.adults = bk.errGuests;
    for (const k of ["leadName", "phone", "hotel"] as const) if (!v[k].trim()) err[k] = d.auth.errRequired;
    // From the list, a typed name must be confirmed as a list entry or as "my hotel is not in the list".
    if (listed && !v.hotelManual && v.hotel.trim() && !v.hotelId) err.hotel = d.hotelPick.errPick;
    setErrors(err);
    const first = Object.keys(err)[0];
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return !first;
  };

  const dayNames = useMemo(() => [1, 2, 3, 4, 5, 6, 0].filter((x) => days.includes(x)).map((x) => d.common.weekdays[x]).join(", "), [days, d]);

  const input = (name: keyof typeof v, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field">
      <label htmlFor={`b-${name}`}>{label}</label>
      <input id={`b-${name}`} name={name === "children" ? "childCount" : name} className="input" value={String(v[name])} onChange={set(name)} aria-invalid={errors[name] ? "true" : undefined} aria-describedby={`b-${name}-h`} {...props} />
      <p id={`b-${name}-h`} className={`help ${errors[name] ? "help--error" : ""}`} aria-live="polite">{errors[name] ?? ""}</p>
    </div>
  );

  const summary = (
    <aside className="book-side" aria-label={bk.summary}>
      <h2 className="h-sub" style={{ marginBottom: 0 }}>{bk.summary}</h2>
      <p><strong>{tourTitle}</strong><br /><span className="muted small">{d.tour.offerBrand}: {brand}</span></p>
      <table className="sum">
        <tbody>
          <tr><th scope="row">{d.common.adults} × {v.adults}</th><td>{v.adults * price.adult} {d.common.eur}</td></tr>
          {v.children > 0 && <tr><th scope="row">{d.common.children} × {v.children}</th><td>{v.children * price.child} {d.common.eur}</td></tr>}
          {v.infants > 0 && <tr><th scope="row">{d.common.infants} × {v.infants}</th><td>{v.infants * price.infant} {d.common.eur}</td></tr>}
          <tr><th scope="row">{bk.partnerPrice}</th><td>{subtotal} {d.common.eur}</td></tr>
          <tr><th scope="row">{bk.pointsUsed}</th><td>{pointsUsed ? `−${pointsUsed}` : "0"}</td></tr>
          <tr className="total"><th scope="row">{bk.total}</th><td>{total} {d.common.eur}</td></tr>
        </tbody>
      </table>
      <p className="small muted">{d.tour.cancellation}: {cancellation}</p>
      <p className="small muted">{bk.priceLocked}</p>
    </aside>
  );

  if (step === 2) {
    return (
      <div className="book">
        <div>
          <ol className="steps-row" aria-label={bk.title}><li>1. {bk.step1}</li><li aria-current="step">2. {bk.step2}</li></ol>
          <dl className="review-dl">
            <div><dt>{bk.date}</dt><dd>{v.date.split("-").reverse().join(".")}</dd></div>
            <div><dt>{d.voucher.guests}</dt><dd>{v.adults} + {v.children} + {v.infants}</dd></div>
            <div><dt>{bk.leadName}</dt><dd>{v.leadName}</dd></div>
            <div><dt>{bk.phone}</dt><dd>{v.phone}</dd></div>
            <div><dt>{bk.hotel}</dt><dd>{v.hotel}{v.room ? `, ${v.room}` : ""}</dd></div>
            {listed && (
              <div><dt>{d.hotelPick.pickupZone}</dt><dd>{v.hotelId && v.district ? `${districtName(v.district)}, ` : ""}<span className="fill">{d.hotelPick.pickupFill}</span></dd></div>
            )}
            <div><dt>{bk.touristLanguage}</dt><dd>{localeNames[v.language as keyof typeof localeNames] ?? v.language}</dd></div>
            <div><dt>{bk.payment}</dt><dd>{bk.payMethods[Number(v.pay)]}</dd></div>
            {v.requests && <div><dt>{bk.requests}</dt><dd>{v.requests}</dd></div>}
          </dl>
          <div className="actions">
            <button className="btn" type="button" onClick={submit} disabled={busy} aria-busy={busy || undefined}>{busy ? bk.sending : bk.confirm}</button>
            <button className="btn btn--quiet" type="button" onClick={() => { setFail(""); setStep(1); }} disabled={busy}>{bk.edit}</button>
          </div>
          <p className="help help--error" aria-live="polite">{fail}</p>
        </div>
        {summary}
      </div>
    );
  }

  return (
    <form ref={formRef} className="book" noValidate onSubmit={(e) => { e.preventDefault(); if (validate()) setStep(2); }}>
      <div>
        <ol className="steps-row" aria-label={bk.title}><li aria-current="step">1. {bk.step1}</li><li>2. {bk.step2}</li></ol>
        <fieldset className="fieldset">
          <legend>{bk.date}</legend>
          <div className="profile-grid">
            {input("date", `${bk.date} (${dayNames})`, { type: "date", min: minDate || undefined })}
          </div>
          <div className="counters">
            {input("adults", d.common.adults, { type: "number", min: 1, max: 40, inputMode: "numeric" })}
            {input("children", d.common.children, { type: "number", min: 0, max: 40, inputMode: "numeric" })}
            {input("infants", d.common.infants, { type: "number", min: 0, max: 10, inputMode: "numeric" })}
          </div>
        </fieldset>
        <fieldset className="fieldset">
          <legend>{d.voucher.tourist}</legend>
          <div className="profile-grid">
            {input("leadName", bk.leadName, { autoComplete: "off" })}
            {input("phone", bk.phone, { type: "tel", inputMode: "tel" })}
            {input("whatsapp", bk.whatsapp, { type: "tel", inputMode: "tel" })}
            <div className="field">
              <label htmlFor="b-language">{bk.touristLanguage}</label>
              <select id="b-language" name="language" className="select" value={v.language} onChange={set("language")}>
                {locales.map((l) => <option key={l} value={l}>{localeNames[l]}</option>)}
                <option value="de">Deutsch</option>
                <option value="pl">Polski</option>
              </select>
              <p className="help" />
            </div>
            {listed
              ? <HotelCombobox d={d} locale={locale} resort={resort} value={hotelValue} onChange={setHotel} error={errors.hotel} />
              : input("hotel", bk.hotel, { autoComplete: "off" })}
            {input("room", bk.room, { autoComplete: "off" })}
          </div>
          {listed && <p className="small muted osm-credit"><a className="link" href="https://www.openstreetmap.org/copyright" rel="license">{d.footer.osm}</a></p>}
          <div className="field">
            <label htmlFor="b-requests">{bk.requests}</label>
            <textarea id="b-requests" name="requests" className="textarea" value={v.requests} onChange={set("requests")} />
          </div>
        </fieldset>
        <fieldset className="fieldset">
          <legend>{bk.payment}</legend>
          <div className="prefs">
            {bk.payMethods.map((m, i) => (
              <label key={m} className="check">
                <input type="radio" name="pay" value={String(i)} checked={v.pay === String(i)} onChange={set("pay")} disabled={i === 2} />
                <span>{m}</span>
              </label>
            ))}
            <label className="check">
              <input type="checkbox" name="points" checked={v.points} onChange={set("points")} disabled={pointsAvailable <= 0} />
              <span>{bk.usePoints} ({bk.pointsAvailable}: {pointsAvailable}{quote && pointsAvailable > 0 ? `, ${bk.pointsMax} ${quote.pointsMax}` : ""})</span>
            </label>
          </div>
        </fieldset>
        <button className="btn" type="submit">{bk.review}</button>
      </div>
      {summary}
    </form>
  );
}
