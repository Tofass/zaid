// The fixed vocabulary of the site: resorts and tour categories. The server is seeded with the same codes
// (backend/seed/catalog.json), so a tour's resort and category always resolve to a name here.
import type { Category, Region, Resort } from "@/lib/types";

const L = (ru: string, tr: string, en: string) => ({ ru, tr, en });

export const regions: Region[] = [{ slug: "antalya", name: L("Анталья", "Antalya", "Antalya") }];

export const resorts: Resort[] = [
  { slug: "kemer", region: "antalya", name: L("Кемер", "Kemer", "Kemer"), known: L("Горы Тавра у самого моря, яхты, канатная дорога на Тахталы", "Denize inen Toroslar, tekneler, Tahtalı teleferiği", "Taurus peaks over the sea, boats, the Tahtalı cable car") },
  { slug: "antalya", region: "antalya", name: L("Анталья", "Antalya", "Antalya"), known: L("Старый город Калеичи и водопады Дюден", "Kaleiçi ve Düden şelaleleri", "The Kaleiçi old town and the Düden waterfalls") },
  { slug: "belek", region: "antalya", name: L("Белек", "Belek", "Belek"), known: L("Широкие пляжи, а рядом античные Перге и Аспендос", "Geniş plajlar, yakınında Perge ve Aspendos", "Wide beaches, with Perge and Aspendos close by") },
  { slug: "side", region: "antalya", name: L("Сиде", "Side", "Side"), known: L("Храм Аполлона у воды и река Манавгат", "Su kenarında Apollon Tapınağı ve Manavgat Irmağı", "The Temple of Apollo by the water and the Manavgat river") },
  { slug: "alanya", region: "antalya", name: L("Алания", "Alanya", "Alanya"), known: L("Крепость на мысе и пещера Дамлаташ", "Burundaki kale ve Damlataş Mağarası", "The castle on the headland and Damlataş cave") },
];

export const categories: Category[] = [
  { slug: "sea", name: L("Море", "Deniz", "Sea") },
  { slug: "nature", name: L("Природа", "Doğa", "Nature") },
  { slug: "history", name: L("История", "Tarih", "History") },
  { slug: "active", name: L("Активные", "Aktif", "Active") },
];

/** Name of a resort or category by its code; an unknown code (added on the server later) shows as the code itself. */
export const nameOf = (list: { slug: string; name: Record<string, string> }[], slug: string, locale: string) =>
  list.find((x) => x.slug === slug)?.name[locale] ?? slug;
