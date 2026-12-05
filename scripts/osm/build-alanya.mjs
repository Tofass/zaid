#!/usr/bin/env node
// Build src/lib/data/alanya-hotels.json from the raw Overpass exports in data/osm/.
// Every hotel comes from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0). Nothing is added by hand.
// Usage: ./scripts/osm/fetch-alanya.sh && node scripts/osm/build-alanya.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

const cfg = read("src/lib/data/alanya-districts.json");
const rawHotels = read("data/osm/alanya-hotels.raw.json");
const rawAreas = read("data/osm/alanya-districts.raw.json");
const DUP_METRES = 150;

// ---------- geometry ----------
const R = 6371000;
const rad = (x) => (x * Math.PI) / 180;
const metres = (a, b) => {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
/** Even-odd ray casting over every segment of the boundary's member ways: ring order is not needed, only closed rings. */
const inside = (pt, segments) => {
  let c = false;
  for (const [a, b] of segments) {
    if ((a.lat > pt.lat) !== (b.lat > pt.lat) && pt.lon < ((b.lon - a.lon) * (pt.lat - a.lat)) / (b.lat - a.lat) + a.lon) c = !c;
  }
  return c;
};

// ---------- districts ----------
const boundaries = new Map(); // OSM boundary name -> segments
for (const e of rawAreas.elements) {
  if (e.type !== "relation" || e.tags?.admin_level === "6") continue;
  const segs = [];
  for (const m of e.members ?? []) {
    if (m.type !== "way" || !m.geometry || (m.role && m.role !== "outer" && m.role !== "inner")) continue;
    for (let i = 1; i < m.geometry.length; i++) segs.push([m.geometry[i - 1], m.geometry[i]]);
  }
  boundaries.set(e.tags.name, { id: e.id, segs });
}
const places = rawAreas.elements.filter((e) => e.type === "node" && e.tags?.name && /^(town|village|suburb)$/.test(e.tags.place));
const placeByName = new Map(places.map((p) => [p.tags.name, p]));

const districtOfBoundary = new Map();
const districtOfPlace = new Map();
const report = { checkedAgainstOsm: [] };
for (const d of cfg.districts) {
  if (d.id === "other") continue;
  for (const b of d.osmBoundaries) {
    if (!boundaries.has(b)) throw new Error(`Boundary "${b}" (${d.id}) not found in OSM export`);
    districtOfBoundary.set(b, d.id);
  }
  for (const p of d.osmPlaces) if (placeByName.has(p)) districtOfPlace.set(p, d.id);
  const main = placeByName.get(d.osmPlaces[0]);
  report.checkedAgainstOsm.push({
    id: d.id,
    osmPlace: main ? { name: main.tags.name, place: main.tags.place, id: main.id } : null,
    osmBoundaries: d.osmBoundaries.map((b) => ({ name: b, relation: boundaries.get(b).id })),
    method: d.osmBoundaries.length ? "boundary, then nearest place" : "nearest place",
  });
  if (!main) throw new Error(`Place "${d.osmPlaces[0]}" (${d.id}) not found inside the Alanya ilçe`);
}

// 1) inside the OSM boundary of a listed district; 2) otherwise the nearest place node of a listed district within maxKm;
// 3) otherwise "other". Unlisted villages and boundaries never take a hotel.
const listedPlaces = places.filter((p) => districtOfPlace.has(p.tags.name));
const assign = (pt) => {
  for (const [name, d] of districtOfBoundary) {
    if (inside(pt, boundaries.get(name).segs)) return { district: d, how: "boundary", near: name };
  }
  let best = null, bestM = Infinity;
  for (const p of listedPlaces) {
    const m = metres(pt, p);
    if (m < bestM) { bestM = m; best = p; }
  }
  if (best && bestM <= cfg.maxKm * 1000) return { district: districtOfPlace.get(best.tags.name), how: "place", near: best.tags.name, km: +(bestM / 1000).toFixed(1) };
  return { district: "other", how: `more than ${cfg.maxKm} km from any listed district`, near: best?.tags.name };
};

// ---------- hotels ----------
const LIFECYCLE = /^(disused|abandoned|was|demolished|razed|removed|destroyed)(:|$)/;
const isClosed = (t) => Object.keys(t).some((k) => LIFECYCLE.test(k)) || ["yes"].includes(t.disused) || ["yes"].includes(t.abandoned);
const norm = (s) => s.toLocaleLowerCase("tr").normalize("NFKD").replace(/\p{M}/gu, "").replace(/ı/g, "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const dropped = { noName: [], closed: [], duplicate: [] };
const kept = [];
for (const e of rawHotels.elements) {
  const t = e.tags ?? {};
  const pt = { lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon };
  const ref = `${e.type}/${e.id}`;
  if (!t.name?.trim()) { dropped.noName.push(ref); continue; }
  if (isClosed(t)) { dropped.closed.push({ ref, name: t.name }); continue; }
  kept.push({ e, t, pt, ref, key: norm(t.name) });
}
// Duplicates: same normalised name within DUP_METRES. Keep the richer object (more tags; a building outline over a bare point).
const weight = (h) => Object.keys(h.t).length + (h.e.type === "node" ? 0 : 5);
kept.sort((a, b) => weight(b) - weight(a));
const hotels = [];
for (const h of kept) {
  const twin = hotels.find((x) => x.key === h.key && metres(x.pt, h.pt) <= DUP_METRES);
  if (twin) { dropped.duplicate.push({ ref: h.ref, name: h.t.name, keptAs: twin.ref }); continue; }
  hotels.push(h);
}

const out = hotels.map((h) => {
  const a = assign(h.pt);
  return {
    id: h.ref,
    resort_id: cfg.resort,
    district_id: a.district,
    name: h.t.name.trim(),
    kind: h.t.tourism === "apartment" ? "apartment" : "hotel",
    lat: +h.pt.lat.toFixed(6),
    lon: +h.pt.lon.toFixed(6),
    pickup_zone: null,
    _a: a,
  };
}).sort((a, b) => a.name.localeCompare(b.name, "tr"));

const byDistrict = Object.fromEntries(cfg.districts.map((d) => [d.id, 0]));
const otherNear = {};
for (const h of out) {
  byDistrict[h.district_id]++;
  if (h.district_id === "other") { const k = `${h._a.near} (${h._a.how})`; otherNear[k] = (otherNear[k] ?? 0) + 1; }
}

const fetchedAt = readFileSync(join(root, "data/osm/fetched-at.txt"), "utf8").trim().split("\n");
const meta = {
  source: "OpenStreetMap via Overpass API",
  license: "© OpenStreetMap contributors, ODbL 1.0",
  osmBase: rawHotels.osm3s?.timestamp_osm_base,
  fetchedAt: fetchedAt[0],
  endpoint: fetchedAt[1],
};
writeFileSync(join(root, "src/lib/data/alanya-hotels.json"), JSON.stringify({ meta, hotels: out.map((h) => Object.fromEntries(Object.entries(h).filter(([k]) => k !== "_a"))) }) + "\n");
// Small companion file: district centres and hotel counts, so pages can show them without loading the hotel list.
const geo = {};
for (const d of cfg.districts) {
  const p = placeByName.get(d.osmPlaces[0]);
  geo[d.id] = { lat: p ? +p.lat.toFixed(5) : null, lon: p ? +p.lon.toFixed(5) : null, osm: p ? `node/${p.id}` : null, hotels: 0 };
}
for (const h of out) geo[h.district_id].hotels++;
writeFileSync(join(root, "src/lib/data/alanya-district-geo.json"), JSON.stringify({ meta, districts: geo }, null, 1) + "\n");

Object.assign(report, {
  meta,
  received: rawHotels.elements.length,
  kept: out.length,
  dropped: { noName: dropped.noName.length, closed: dropped.closed, duplicate: dropped.duplicate },
  byDistrict,
  otherByNearestPlace: otherNear,
  assignedBy: { boundary: out.filter((h) => h._a.how === "boundary").length, place: out.filter((h) => h._a.how === "place").length },
});
writeFileSync(join(root, "data/osm/alanya-report.json"), JSON.stringify(report, null, 2) + "\n");

console.log(`received ${report.received}, kept ${report.kept}; dropped: no name ${dropped.noName.length}, closed ${dropped.closed.length}, duplicates ${dropped.duplicate.length}`);
console.log("by district:", byDistrict);
console.log("other, by nearest place:", otherNear);
