// Geography layer: regions → resorts → districts → hotels. The screens use only these functions, so the JSON behind
// them can be replaced by the API without touching the UI. The hotel list is loaded with import(), which puts it in its
// own chunk: it is fetched only by the screens that search hotels, never bundled into every page.
import alanyaDistricts from "@/lib/data/alanya-districts.json";
import alanyaGeo from "@/lib/data/alanya-district-geo.json";
import type { District, Hotel, ResortSlug } from "@/lib/types";
import { live } from "@/lib/api";
import { getHotelsLive } from "@/lib/data";

const geo = alanyaGeo.districts as Record<string, { lat: number | null; lon: number | null; osm: string | null; hotels: number }>;

const districtsByResort: Record<string, District[]> = {
  alanya: alanyaDistricts.districts.map((d) => ({ id: d.id, resort: "alanya", name: d.name, ...geo[d.id] })),
};

/** Resorts whose hotels are in the list. Other resorts keep a free-text hotel field until their data is added. */
export const hasHotelList = (resort: string): resort is ResortSlug => Boolean(districtsByResort[resort]);
export const getDistricts = (resort: string): District[] => districtsByResort[resort] ?? [];
export const hotelDataMeta = alanyaGeo.meta;

/** sessionStorage key: the catalogue stores the picked district, the booking form starts its hotel search there. */
export const DISTRICT_CONTEXT_KEY = "elzatours.district";

const cache = new Map<ResortSlug, Promise<Hotel[]>>();
export function getHotels(resort: ResortSlug): Promise<Hotel[]> {
  if (!hasHotelList(resort)) return Promise.resolve([]);
  if (live) return getHotelsLive(resort);
  if (!cache.has(resort)) cache.set(resort, import("@/lib/data/alanya-hotels.json").then((m) => m.default.hotels as Hotel[]));
  return cache.get(resort)!;
}

/** Case- and accent-insensitive key, with Turkish dotted and dotless i folded together. */
export const searchKey = (s: string) =>
  s.toLocaleLowerCase("tr").normalize("NFKD").replace(/\p{M}/gu, "").replace(/ı/g, "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Hotels whose name contains every typed word; names starting with the query come first. */
export function filterHotels(hotels: Hotel[], { district, q }: { district?: string; q?: string }): Hotel[] {
  const words = searchKey(q ?? "").split(" ").filter(Boolean);
  const key = words.join(" ");
  const list = hotels.filter((h) => (!district || h.district_id === district) && words.every((w) => searchKey(h.name).includes(w)));
  return key ? list.sort((a, b) => Number(!searchKey(a.name).startsWith(key)) - Number(!searchKey(b.name).startsWith(key))) : list;
}
