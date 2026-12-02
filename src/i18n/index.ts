import ru, { type Dict } from "./ru";
import tr from "./tr";
import en from "./en";
import type { Locale } from "./config";

const dicts: Record<Locale, Dict> = { ru, tr, en };
export const getDict = (l: Locale): Dict => dicts[l];
export type { Dict };
