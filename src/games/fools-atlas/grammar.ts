import type { Locale } from "@/lib/types";
import { SEAS, placeName } from "./names";
import type { Code } from "./pages";

/** A name ready for a sentence: "the Netherlands", "of the Netherlands", "in the Netherlands". */
export interface Forms { nom: string; of: string; in: string; many: boolean }

const THE = new Set(["ARE", "BHS", "CAF", "COM", "DOM", "GBR", "NLD", "PHL", "SLB", "USA", "Falkland Is.", "Faeroe Is.", "Åland", "Isle of Man", "Cayman Is.", "Turks and Caicos Is.", "U.S. Virgin Is.", "S. Geo. and the Is."]);

/** German names that need an article: nominative, genitive, with "in"; a plus in front marks a plural. */
const ARTICLE: Record<Code, string> = {
  CHE: "die Schweiz|der Schweiz|in der Schweiz", TUR: "die Türkei|der Türkei|in der Türkei", SVK: "die Slowakei|der Slowakei|in der Slowakei",
  MNG: "die Mongolei|der Mongolei|in der Mongolei", UKR: "die Ukraine|der Ukraine|in der Ukraine",
  DOM: "die Dominikanische Republik|der Dominikanischen Republik|in der Dominikanischen Republik",
  CAF: "die Zentralafrikanische Republik|der Zentralafrikanischen Republik|in der Zentralafrikanischen Republik",
  COD: "die Demokratische Republik Kongo|der Demokratischen Republik Kongo|in der Demokratischen Republik Kongo", COG: "die Republik Kongo|der Republik Kongo|in der Republik Kongo",
  TCD: "der Tschad|des Tschad|im Tschad", IRN: "der Iran|des Iran|im Iran", IRQ: "der Irak|des Irak|im Irak", YEM: "der Jemen|des Jemen|im Jemen", LBN: "der Libanon|des Libanon|im Libanon",
  SDN: "der Sudan|des Sudan|im Sudan", SSD: "der Südsudan|des Südsudan|im Südsudan",
  GBR: "das Vereinigte Königreich|des Vereinigten Königreichs|im Vereinigten Königreich",
  NLD: "+die Niederlande|der Niederlande|in den Niederlanden", USA: "+die Vereinigten Staaten|der Vereinigten Staaten|in den Vereinigten Staaten",
  ARE: "+die Vereinigten Arabischen Emirate|der Vereinigten Arabischen Emirate|in den Vereinigten Arabischen Emiraten", PHL: "+die Philippinen|der Philippinen|auf den Philippinen",
  BHS: "+die Bahamas|der Bahamas|auf den Bahamas", COM: "+die Komoren|der Komoren|auf den Komoren", SLB: "+die Salomonen|der Salomonen|auf den Salomonen",
  "Falkland Is.": "+die Falklandinseln|der Falklandinseln|auf den Falklandinseln", "Faeroe Is.": "+die Färöer|der Färöer|auf den Färöern", "Åland": "+die Ålandinseln|der Ålandinseln|auf den Ålandinseln",
  "Isle of Man": "die Isle of Man|der Isle of Man|auf der Isle of Man", "Cayman Is.": "+die Kaimaninseln|der Kaimaninseln|auf den Kaimaninseln", "Turks and Caicos Is.": "+die Turks- und Caicosinseln|der Turks- und Caicosinseln|auf den Turks- und Caicosinseln",
  "U.S. Virgin Is.": "+die Jungferninseln|der Jungferninseln|auf den Jungferninseln", "S. Geo. and the Is.": "Südgeorgien|von Südgeorgien|auf Südgeorgien", "Siachen Glacier": "der Siachen-Gletscher|des Siachen-Gletschers|am Siachen-Gletscher",
};
const ENGLISH: Record<Code, string> = { COG: "the Republic of the Congo", COD: "the Democratic Republic of the Congo", "Siachen Glacier": "the Siachen Glacier" };

export function formsOf(code: Code, locale: Locale): Forms {
  const name = placeName(code, locale);
  if (locale === "en") { const nom = ENGLISH[code] ?? (THE.has(code) ? `the ${name}` : name); return { nom, of: `of ${nom}`, in: `in ${nom}`, many: false }; }
  const entry = ARTICLE[code];
  if (!entry) return { nom: name, of: `von ${name}`, in: `in ${name}`, many: false };
  const [nom, of, inside] = entry.replace("+", "").split("|");
  return { nom, of, in: inside, many: entry.startsWith("+") };
}

export const seaName = (id: string, locale: Locale) => SEAS[id].say[locale];
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
