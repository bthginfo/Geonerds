import { geoArea, geoCentroid } from "d3-geo";
import { getCountryByCca3, getCountryByCcn3 } from "@/data/countries";
import type { CountryFeature } from "@/lib/geo";
import type { Locale } from "@/lib/types";
import { FLAG_SIGNS, RUNS, SEA_PAIRS, SHAPES, WHERE } from "./facts";
import { formsOf, upper } from "./grammar";
import { ISLANDS } from "./islands";
import { CITIES, LINES, TITLES, capitalName, islandName, placeName } from "./names";
import type { AtlasPage, Code, Spot } from "./pages";
import type { Prank } from "./pranks";

const RAD = Math.PI / 180;
const cache = new WeakMap<readonly CountryFeature[], Map<Code, Spot>>();

/** Middle of the largest part of every country. */
export function centresOf(world: readonly CountryFeature[]): ReadonlyMap<Code, Spot> {
  const known = cache.get(world);
  if (known) return known;
  const centres = new Map<Code, Spot>(), largest = new Map<Code, number>();
  for (const { id, geometry, properties } of world) {
    const code = getCountryByCcn3(id ?? "")?.cca3 ?? properties.name, parts = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    for (const coordinates of parts) {
      const part = { type: "Polygon" as const, coordinates }, area = geoArea(part);
      if (area <= (largest.get(code) ?? 0)) continue;
      const [lng, lat] = geoCentroid(part);
      largest.set(code, area);
      centres.set(code, [lng, lat]);
    }
  }
  cache.set(world, centres);
  return centres;
}

const WINDS: Record<Locale, readonly string[]> = {
  en: ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"],
  de: ["nördlich", "nordöstlich", "östlich", "südöstlich", "südlich", "südwestlich", "westlich", "nordwestlich"],
};

const w = (en: string, de: string): Record<Locale, string> => ({ en, de });
const offset = (from: Spot, to: Spot) => { const dx = (((to[0] - from[0] + 540) % 360) - 180) * Math.cos(((from[1] + to[1]) / 2) * RAD); return [dx, to[1] - from[1]] as const; };
export const degreesApart = (a: Spot, b: Spot) => Math.hypot(...offset(a, b));

/** How people say it where two countries wrap round each other, by the smaller and the larger one. */
const SAID: Record<string, number> = { "NOR/SWE": 6, "MYS/THA": 4, "LAO/VNM": 6 };

/** 0 north to 7 north-west; the four main winds get a wider sector because that is how people speak. */
export function windOf(from: Spot, to: Spot): number {
  const [dx, dy] = offset(from, to), angle = (Math.atan2(dx, dy) / RAD + 360) % 360, main = Math.round(angle / 90);
  return Math.abs(angle - main * 90) <= 28 ? (main % 4) * 2 : Math.floor(angle / 90) * 2 + 1;
}

const areaOf = (code: Code) => getCountryByCca3(code)?.area ?? 0;

/**
 * The simplest true comparison between a country and one near it with a name on the page.
 * A country that was drawn too large is set beside a larger one, one that was too small beside a smaller one.
 */
function comparison(page: AtlasPage, code: Code, tooLarge: boolean, locale: Locale, centre: (code: Code) => Spot): string {
  const own = areaOf(code), self = formsOf(code, locale), en = locale === "en", all = page.names.filter((one) => one !== code && areaOf(one));
  const telling = all.filter((one) => (tooLarge ? areaOf(one) > own * 0.94 : areaOf(one) < own * 1.06));
  const [{ one, ratio }] = (telling.length ? telling : all).map((one) => {
    const quotient = areaOf(one) / own, ratio = Math.max(quotient, 1 / quotient), error = ratio < 2.7 ? 0 : Math.abs(ratio / Math.round(ratio) - 1);
    return { one, ratio, cost: Math.log2(ratio) + error * 8 + degreesApart(centre(code), centre(one)) / 40 };
  }).sort((a, b) => a.cost - b.cost);
  const other = formsOf(one, locale), larger = areaOf(one) > own, is = (self.many ? "sind" : "ist");
  if (ratio < 1.07) return en ? `${upper(self.nom)} is about as large as ${other.nom}.` : `${upper(self.nom)} ${is} etwa so groß wie ${other.nom}.`;
  if (ratio < 1.8) {
    const little = ratio < 1.35;
    return en ? `${upper(self.nom)} is ${little ? "a little" : "clearly"} ${larger ? "smaller" : "larger"} than ${other.nom}.` : `${upper(self.nom)} ${is} ${little ? "etwas" : "deutlich"} ${larger ? "kleiner" : "größer"} als ${other.nom}.`;
  }
  const [big, small] = larger ? [other, self] : [self, other], times = ratio < 100 ? Math.round(ratio) : Math.round(ratio / 10) * 10;
  const how = ratio < 2.2 ? w("about twice", "etwa doppelt so groß") : ratio < 2.7 ? w("more than twice", "mehr als doppelt so groß") : w(`about ${times} times`, `etwa ${times}-mal so groß`);
  return en ? `${upper(big.nom)} is ${how.en} as large as ${small.nom}.` : `${upper(big.nom)} ${big.many ? "sind" : "ist"} ${how.de} wie ${small.nom}.`;
}

export interface Explanation {
  /** The mistake in two or three words. */
  what: string;
  /** What is right. */
  right: string;
}

export function explain(prank: Prank, page: AtlasPage, locale: Locale, centres: ReadonlyMap<Code, Spot>): Explanation {
  const en = locale === "en", form = (code: Code) => formsOf(code, locale), say = (what: string, was: string, right: string): Explanation => ({ what: en ? what : was, right });
  const centre = (code: Code): Spot => centres.get(code) ?? page.centre;
  const lies = (code: Code, where: string) => { const self = form(code); return `${upper(self.nom)} ${en ? "lies" : self.many ? "liegen" : "liegt"} ${where}.`; };
  const capital = (code: Code) => { const name = capitalName(code, locale), of = form(code).of; return en ? `${name} is the capital ${of}` : `${name} ist die Hauptstadt ${of}`; };
  switch (prank.kind) {
    case "names": { const [small, big] = areaOf(prank.a) < areaOf(prank.b) ? [prank.a, prank.b] : [prank.b, prank.a]; return say("Names swapped", "Namen vertauscht", lies(small, `${WINDS[locale][SAID[`${small}/${big}`] ?? windOf(centre(big), centre(small))]} ${form(big).of}`)); }
    case "flipped": return prank.how === "mirrored" ? say("Mirrored", "Gespiegelt", SHAPES[`mirrored:${prank.code}`][locale]) : say("Upside down", "Auf dem Kopf", SHAPES[`turned:${prank.code}`][locale]);
    case "size": return prank.times > 1 ? say("Much too big", "Viel zu groß", comparison(page, prank.code, true, locale, centre)) : say("Much too small", "Viel zu klein", comparison(page, prank.code, false, locale, centre));
    case "missing": return say(`${placeName(prank.code, locale)} forgotten`, `${placeName(prank.code, locale)} vergessen`, lies(prank.code, WHERE[prank.code][locale]));
    case "twin": return say("Drawn twice", "Doppelt gezeichnet", en ? `There is only one ${placeName(prank.code, locale)}, ${WHERE[prank.code].en}.` : `${upper(form(prank.code).nom)} gibt es nur einmal, ${WHERE[prank.code].de}.`);
    case "moved": return say("Drifted away", "Abgetrieben", lies(prank.code, WHERE[prank.code][locale]));
    case "island": {
      const name = islandName(prank.id, locale).join(" "), charted = ISLANDS[prank.id].charted?.[locale];
      return say("Made up", "Frei erfunden", charted ? (en ? `${name} ${charted}, but it was never there.` : `${name} ${charted}, gab es aber nie.`) : (en ? `There is no ${name}.` : `${name} gibt es nicht.`));
    }
    case "capital": {
      if (prank.how === "swapped") return say("Capitals swapped", "Hauptstädte vertauscht", en ? `${capital(prank.a)}, ${capitalName(prank.b, locale)} that ${form(prank.b).of}.` : `${capital(prank.a)}, ${capitalName(prank.b, locale)} die ${form(prank.b).of}.`);
      if (prank.how === "strayed") return say("Capital astray", "Hauptstadt verirrt", en ? `${capitalName(prank.code, locale)} is ${form(prank.code).in}, not ${form(prank.into).in}.` : `${capitalName(prank.code, locale)} liegt ${form(prank.code).in}, nicht ${form(prank.into).in}.`);
      return say("Wrong capital", "Falsche Hauptstadt", en ? `The capital ${form(prank.code).of} is ${capitalName(prank.code, locale)}, not ${CITIES[prank.city].name.en}.` : `Die Hauptstadt ${form(prank.code).of} ist ${capitalName(prank.code, locale)}, nicht ${CITIES[prank.city].name.de}.`);
    }
    case "flags": { const { of } = form(prank.a), sign = FLAG_SIGNS[prank.a][locale], is = sign.startsWith("="); return say("Flags swapped", "Flaggen vertauscht", en ? `The flag ${of} ${is ? "is" : "shows"} ${sign.replace("=", "")}.` : `Die Flagge ${of} ${is ? "ist" : "zeigt"} ${sign.replace("=", "")}.`); }
    case "seas": return say("Seas swapped", "Meere vertauscht", SEA_PAIRS[`${prank.a}-${prank.b}`][locale]);
    case "line": {
      const [one, other] = [LINES[prank.id], prank.how === "shifted" ? null : LINES[prank.as]];
      if (prank.how === "shifted") return say("Line in the wrong place", "Linie verrutscht", RUNS[`${page.id}/${prank.id}`][locale]);
      if (prank.how === "renamed") return say("Wrong label", "Falsch beschriftet", en ? `This line is ${one.say.en}, not ${other?.say.en}.` : `Diese Linie ist ${one.say.de}, nicht ${other?.say.de}.`);
      return say("Labels swapped", "Beschriftung vertauscht", RUNS[`${page.id}/${prank.id}`]?.[locale] ?? RUNS[`${page.id}/${prank.as}`][locale]);
    }
    case "compass": return prank.how === "eastwest" ? say("East and west swapped", "Ost und West vertauscht", en ? "With north at the top, east is on the right." : "Ist Norden oben, liegt Osten rechts.") : say("Compass turned", "Windrose verdreht", en ? "On this map, north is at the top." : "Auf dieser Karte ist Norden oben.");
    case "title": { const shows = (id: string) => (TITLES[id].shows ?? TITLES[id].name)[locale]; return say("Wrong heading", "Falsche Überschrift", en ? `This page shows ${shows(page.id)}, not ${shows(prank.as)}.` : `Diese Seite zeigt ${shows(page.id)}, nicht ${shows(prank.as)}.`); }
  }
}
