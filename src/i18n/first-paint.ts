import type { Locale } from "@/lib/types";

/** What the visitor chose, or the browser's language on the very first visit. */
export function startLocale(stored: string | null, browser: string | undefined): Locale {
  let chosen: unknown = null;
  try { chosen = stored && (JSON.parse(stored) as { state?: { locale?: unknown } }).state?.locale; } catch { /* Unreadable: as on a first visit. */ }
  if (chosen === "de" || chosen === "en") return chosen;
  return /^de\b/i.test(browser ?? "") ? "de" : "en";
}

/** Pages without a German address of their own are sent in English. Whoever reads German
 * waits for the translation instead of watching the page flip (see [data-wait] in globals.css). */
export const LANGUAGE_SCRIPT = `(function(){try{if(/^\\/de(\\/|$)/.test(location.pathname))return;var g=localStorage.getItem("geonerds-settings"),s=g&&JSON.parse(g).state;if(g?s&&s.locale==="de":/^de\\b/i.test(navigator.language))document.documentElement.dataset.wait=""}catch(e){}})()`;

/** Tab titles of the pages that are sent in English only. */
const GERMAN_TITLES: Record<string, string> = {
  "/": "Geografie-Spiele und Quiz kostenlos",
  "/daily": "Tägliche Challenge",
  "/weekly": "Wöchentliche Challenge",
  "/challenges": "Geografie-Duelle",
  "/leaderboard": "Bestenliste",
  "/profile": "Dein Profil",
  "/collection": "Länder-Sammlung",
  "/badges": "Abzeichen",
  "/settings": "Einstellungen",
  "/how-to": "Anleitung",
  "/privacy": "Datenschutz",
  "/impressum": "Impressum",
};

export function germanTitle(pathname: string, gameName: (id: string) => string | null): string | null {
  const game = /^\/play\/([a-z0-9-]+)$/.exec(pathname);
  const title = game ? gameName(game[1]) : GERMAN_TITLES[pathname];
  return title ? `${title} · GeoNerds` : null;
}

/** Puts a title in the tab, or the one the server sent when there is none. */
export function showTitle(own: string | null) {
  const element = document.querySelector<HTMLElement>("head > title");
  if (!element) return;
  // A title that is neither the last one shown here nor the one sent belongs to a new page.
  if (element.dataset.shown !== element.textContent) element.dataset.sent = element.textContent ?? "";
  const text = own ?? element.dataset.sent ?? "";
  if (element.textContent !== text) element.textContent = text;
  element.dataset.shown = text;
}
