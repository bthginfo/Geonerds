import type { Locale } from "@/lib/types";

/** German has its own URLs (/de, /de/play/...) so search engines can index it. */
export function localeFromPath(pathname: string | null | undefined): Locale | null {
  return pathname === "/de" || pathname?.startsWith("/de/") ? "de" : null;
}

/** The path without its language prefix. */
export function basePath(pathname: string | null | undefined): string {
  if (!localeFromPath(pathname)) return pathname || "/";
  return pathname!.slice(3) || "/";
}

/** Home and game links stay inside the German section when the visitor is in it. */
export function localizedHref(href: string, pathname: string | null | undefined): string {
  if (localeFromPath(pathname) !== "de") return href;
  return href === "/" ? "/de" : href.startsWith("/play/") ? `/de${href}` : href;
}
