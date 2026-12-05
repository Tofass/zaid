"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Dict } from "@/i18n";
import { tx, type Locale } from "@/i18n/config";
import { DISTRICT_CONTEXT_KEY, filterHotels, getDistricts, getHotels } from "@/lib/geo";
import { pickupZones } from "@/config/pickup";
import type { Hotel, ResortSlug } from "@/lib/types";

export type HotelValue = { hotel: string; hotelId: string; district: string; manual: boolean };

const LIMIT = 50;
const optId = (i: number) => `b-hotel-opt-${i}`;

type Props = { d: Dict; locale: Locale; resort: ResortSlug; value: HotelValue; onChange: (v: HotelValue) => void; error?: string };

/** District select plus an ARIA 1.2 combobox (list autocomplete) over the resort's hotels, with a way out for hotels not in the list. */
export default function HotelCombobox({ d, locale, resort, value, onChange, error }: Props) {
  const t = d.hotelPick;
  const districts = useMemo(() => getDistricts(resort), [resort]);
  const [hotels, setHotels] = useState<Hotel[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const manualRef = useRef<HTMLInputElement>(null);
  const focusManual = useRef(false);

  useEffect(() => {
    let live = true;
    getHotels(resort).then((h) => live && setHotels(h), () => live && setFailed(true));
    return () => { live = false; };
  }, [resort]);

  // Start from the district picked in the catalogue, once, if the partner has not chosen one here.
  useEffect(() => {
    const ctx = window.sessionStorage.getItem(DISTRICT_CONTEXT_KEY);
    if (!value.district && ctx && districts.some((x) => x.id === ctx)) onChange({ ...value, district: ctx });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (value.manual && focusManual.current) { focusManual.current = false; manualRef.current?.focus(); }
  }, [value.manual]);

  const matches = useMemo(() => (hotels ? filterHotels(hotels, { district: value.district || undefined, q: value.hotel }) : []), [hotels, value.district, value.hotel]);
  const shown = matches.slice(0, LIMIT);
  const optionCount = shown.length + 1; // + "my hotel is not in the list"

  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`#${optId(active)}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const districtName = (id: string) => { const x = districts.find((y) => y.id === id); return x ? tx(x.name, locale) : ""; };
  const picked = value.hotelId ? hotels?.find((h) => h.id === value.hotelId) : undefined;

  const choose = (i: number) => {
    if (i < shown.length) {
      const h = shown[i];
      onChange({ ...value, hotel: h.name, hotelId: h.id, district: h.district_id, manual: false });
    } else {
      focusManual.current = true;
      onChange({ ...value, hotelId: "", manual: true });
    }
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) { setOpen(true); setActive(e.altKey ? -1 : 0); } else setActive((a) => Math.min(a + 1, optionCount - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((a) => (!open || a < 0 ? optionCount - 1 : Math.max(a - 1, 0)));
    } else if (e.key === "Enter") {
      if (open && active >= 0) { e.preventDefault(); choose(active); }
    } else if (e.key === "Escape") {
      if (open) { e.preventDefault(); setOpen(false); setActive(-1); }
      else if (value.hotel) { e.preventDefault(); onChange({ ...value, hotel: "", hotelId: "" }); }
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  if (value.manual || failed) {
    return (
      <div className="hotel-pick hotel-pick--manual">
        <div className="field">
          <label htmlFor="b-hotel">{t.manual}</label>
          <input ref={manualRef} id="b-hotel" name="hotel" className="input" value={value.hotel} autoComplete="off" aria-invalid={error ? "true" : undefined} aria-describedby="b-hotel-h"
            onChange={(e) => onChange({ ...value, hotel: e.target.value, hotelId: "" })} />
          <p id="b-hotel-h" className={`help ${error ? "help--error" : ""}`} aria-live="polite">{error ?? (failed ? t.loadError : t.manualNote)}</p>
        </div>
        {!failed && (
          <button type="button" className="btn btn--quiet btn--sm hotel-back" onClick={() => onChange({ ...value, hotel: "", hotelId: "", manual: false })}>{t.backToList}</button>
        )}
      </div>
    );
  }

  const zone = picked?.pickup_zone ? pickupZones[picked.pickup_zone] : undefined;
  let status: React.ReactNode = t.hint;
  if (error) status = error;
  else if (!hotels) status = t.loading;
  else if (picked) status = <>{districtName(picked.district_id)}. {t.pickupZone}: {zone ? zone.time : <span className="fill">{t.pickupFill}</span>}</>;
  else if (open && value.hotel && !matches.length) status = t.noMatch;
  else if (open && matches.length > LIMIT) status = `${t.shown} ${LIMIT} ${t.of} ${matches.length}`;

  return (
    <div className="hotel-pick">
      <div className="field">
        <label htmlFor="b-district">{t.district}</label>
        <select id="b-district" name="district" className="select" value={value.district}
          onChange={(e) => { onChange({ ...value, district: e.target.value, hotel: value.hotelId ? "" : value.hotel, hotelId: "" }); setActive(-1); }}>
          <option value="">{t.anyDistrict}</option>
          {districts.map((x) => <option key={x.id} value={x.id} disabled={x.hotels === 0}>{tx(x.name, locale)} ({x.hotels})</option>)}
        </select>
        <p className="help" />
      </div>
      <div className="field">
        <label id="b-hotel-label" htmlFor="b-hotel">{t.hotel}</label>
        <div className="combo">
          <input id="b-hotel" name="hotel" className="input" type="text" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="b-hotel-list"
            aria-activedescendant={open && active >= 0 ? optId(active) : undefined} aria-invalid={error ? "true" : undefined} aria-describedby="b-hotel-h"
            autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={value.hotel}
            onChange={(e) => { onChange({ ...value, hotel: e.target.value, hotelId: "" }); setOpen(true); setActive(-1); }}
            onClick={() => setOpen(true)} onKeyDown={onKeyDown} onBlur={() => { setOpen(false); setActive(-1); }} />
          <ul ref={listRef} id="b-hotel-list" role="listbox" aria-labelledby="b-hotel-label" className="combo-list" hidden={!open || !hotels}>
            {shown.map((h, i) => (
              <li key={h.id} id={optId(i)} role="option" aria-selected={h.id === value.hotelId} data-active={i === active || undefined} className="combo-opt"
                onMouseDown={(e) => e.preventDefault()} onClick={() => choose(i)}>
                <span>{h.name}</span>
                {!value.district && <small><span className="visually-hidden">, </span>{districtName(h.district_id)}</small>}
              </li>
            ))}
            <li id={optId(shown.length)} role="option" aria-selected={false} data-active={active === shown.length || undefined} className="combo-opt combo-opt--manual"
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(shown.length)}>
              <span>{t.notListed}</span>
            </li>
          </ul>
        </div>
        <p id="b-hotel-h" className={`help ${error ? "help--error" : ""}`} aria-live="polite">{status}</p>
      </div>
    </div>
  );
}
