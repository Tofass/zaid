import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";

export function middleware(req: NextRequest) {
  const seg = req.nextUrl.pathname.split("/")[1] ?? "";
  if (isLocale(seg)) return NextResponse.next();
  const pref = req.cookies.get("locale")?.value;
  const locale = pref && isLocale(pref) ? pref : defaultLocale;
  const url = req.nextUrl.clone();
  url.pathname = `/${locale}${req.nextUrl.pathname === "/" ? "" : req.nextUrl.pathname}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next|api|favicon.ico|.*\\..*).*)"] };
