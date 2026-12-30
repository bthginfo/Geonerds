import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { confusableFlags } from "@/games/flags/confusable";
import { COUNTRY_FACTS } from "@/lib/country-facts";
import { languageLabel, defensibleLanguages, officialLanguages } from "@/lib/languages";
import { createSeededRandom, seededShuffle } from "@/lib/random";
import { inSubregion, regionLabel } from "@/lib/regions";
import type { Country } from "@/lib/types";
import { formatNumber, haversineKm } from "@/lib/utils";
import { ARTICLES, BAUBLE_FLAGS, BETWEEN, CANDLE_LANDS, CITIES, GREETINGS, NO_OUTLINE, PLACES, PUZZLE_FLAGS, SCARVES, SKIES, STAR_FLAGS, TRAILS, WOOL, type City, type Frame, type Text, type Wool } from "./lore";

/** Twenty-four doors, twenty-four kinds of puzzle. */
export const KINDS = [
  "cookie", "bauble", "letters", "stars", "scarf", "post", "ribbons", "compass", "flight", "clock", "route", "tree",
  "candles", "intruder", "memory", "swap", "gap", "wishes", "starcount", "north", "parcel", "places", "fib", "final",
] as const;
export type Kind = (typeof KINDS)[number];

export interface Option { id: string; label: Text; /** Flag or outline that belongs to it. */ cca3?: string }
export type Picture =
  | { type: "cookie" | "bauble" | "flag" | "hole"; cca3: string }
  | { type: "card"; text: string; lang: string }
  | { type: "sign"; text: Text }
  | { type: "sky"; stars: number }
  | { type: "heart" }
  | { type: "wishes"; clues: Text[] };

interface Common {
  kind: Kind;
  door: number;
  ask: Text;
  /** The solution in words. */
  answer: Text;
  /** Something true about it. */
  fact?: Text;
  /** The country it is about: flag, small globe and collection. */
  cca3?: string;
}
export type PickPuzzle = Common & { ui: "pick"; picture: Picture; options: Option[]; right: string; show: "names" | "cookies" | "flags" | "sentences" };
export type Letters = Common & { ui: "letters"; word: Text; tiles: Text; land: string };
export type Stars = Common & { ui: "stars"; frame: Frame; cities: City[]; target: number };
export type Scarf = Common & { ui: "scarf"; land: string; upright: boolean; stripes: Wool[]; balls: Wool[] };
export type Ribbons = Common & { ui: "ribbons"; lands: string[]; capitals: string[] };
export type Compass = Common & { ui: "compass"; from: City; to: City; bearing: number };
export type Flight = Common & { ui: "flight"; to: City; km: number };
/** Tap in the right order: `items` is the solution, `shown` how they lie on the table. */
export type Order = Common & { ui: "order"; look: "clock" | "tree"; items: { id: string; label: Text; note: Text; cca3?: string }[]; shown: number[] };
export type Route = Common & { ui: "route"; frame: Frame; start: string; goal: string; steps: number; path: string[] };
export type Candles = Common & { ui: "candles"; land: string; neighbours: string[] };
export type Memory = Common & { ui: "memory"; cards: { land: string; side: "flag" | "name" }[] };
export type Swap = Common & { ui: "swap"; land: string; tiles: number[]; swaps: number };
export type North = Common & { ui: "north"; pairs: { cities: [City, City]; right: 0 | 1 }[] };
export type Parcel = Common & { ui: "parcel"; frame: Frame; city: City; /** Kilometres that still count as a hit. */ reach: number };
export type Final = Common & { ui: "final"; parts: PickPuzzle[] };
export type Puzzle = PickPuzzle | Letters | Stars | Scarf | Ribbons | Compass | Flight | Order | Route | Candles | Memory | Swap | North | Parcel | Final;

const UI: Record<Kind, Puzzle["ui"]> = {
  cookie: "pick", bauble: "pick", letters: "letters", stars: "stars", scarf: "scarf", post: "pick", ribbons: "ribbons", compass: "compass", flight: "flight", clock: "order", route: "route", tree: "order",
  candles: "candles", intruder: "pick", memory: "memory", swap: "swap", gap: "pick", wishes: "pick", starcount: "pick", north: "north", parcel: "parcel", places: "pick", fib: "pick", final: "final",
};

// ── Small helpers ─────────────────────────────────────────────────────

const both = (make: (locale: "en" | "de") => string): Text => ({ en: make("en"), de: make("de") });
const land = (cca3: string): Country => getCountryByCca3(cca3)!;
export const nameOf = (cca3: string): Text => both((locale) => countryName(land(cca3), locale));
export const capitalOf = (cca3: string): Text => both((locale) => capitalLabel(land(cca3), locale));
type Spot = Pick<City, "lat" | "lng">;
export const kmBetween = (a: Spot, b: Spot) => haversineKm([a.lng, a.lat], [b.lng, b.lat]);

/** The direction in which one starts out, in degrees from north. */
export function bearing(from: Spot, to: Spot): number {
  const rad = Math.PI / 180, a = from.lat * rad, b = to.lat * rad, d = (to.lng - from.lng) * rad;
  return (Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) / rad + 360) % 360;
}
/** The direction as it looks on a map. */
function mapBearing(from: Spot, to: Spot): number {
  const rad = Math.PI / 180, y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));
  return (Math.atan2((to.lng - from.lng) * rad, y(to.lat) - y(from.lat)) / rad + 360) % 360;
}
export const turnBetween = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Fewest borders between two countries, walking over land. */
export function stepsBetween(start: string, goal: string): Map<string, number> {
  const steps = new Map([[goal, 0]]), queue = [goal];
  for (let i = 0; i < queue.length && queue[i] !== start; i++) for (const next of getCountryByCca3(queue[i])?.borders ?? []) if (!steps.has(next)) { steps.set(next, steps.get(queue[i])! + 1); queue.push(next); }
  return steps;
}

interface Kit {
  door: number;
  random: () => number;
  one: <T>(list: readonly T[]) => T;
  mix: <T>(list: readonly T[]) => T[];
  /** Countries that nobody has met in this calendar yet, if there are any left. */
  fresh: (list: readonly string[]) => string[];
  use: (...cca3: string[]) => void;
}
const FAMILIAR = COUNTRIES.filter((c) => c.unMember && c.difficulty <= 2);
const OUTLINED = FAMILIAR.filter((c) => c.area > 25_000 && !NO_OUTLINE.has(c.cca3));
/** A country in a sentence: "die Türkei", and after a preposition "den Iran". */
const spoken = (cca3: string) => { const name = nameOf(cca3), { en = name.en, de = name.de } = ARTICLES[cca3] ?? {}; return { en, de, object: de.replace(/^der /, "den ") }; };
/** Countries that may stand among the wrong answers. */
const KNOWN = COUNTRIES.filter((c) => c.unMember && c.difficulty <= 3), KNOWN_OUTLINED = KNOWN.filter((c) => c.area > 10_000 && !NO_OUTLINE.has(c.cca3));
const codes = (list: readonly Country[]) => list.map((c) => c.cca3);

/** Facts that open with "it" need the name of the country right above them. */
const VAGUE = { en: /^(It|Its|They|Their|She|He|Here|There)\b/, de: /^(Es|Sie|Er|Seine?r?|Ihre?r?|Hier|Dort|Dieses|Das Land)\b/ };
const factOf = (kit: Kit, cca3: string, named = true): Text | undefined => { const facts = COUNTRY_FACTS[cca3]?.filter((fact) => named || (!VAGUE.en.test(fact.en) && !VAGUE.de.test(fact.de))); return facts?.length ? kit.one(facts) : undefined; };
const option = (cca3: string): Option => ({ id: cca3, label: nameOf(cca3), cca3 });

/** Wrong answers from the same part of the world and of a similar size. */
function company(kit: Kit, cca3: string, count: number, allowed: readonly Country[] = KNOWN): string[] {
  const own = land(cca3), far = (c: Country) => Math.abs(Math.log(c.area / own.area)) + (c.subregion === own.subregion ? 0 : c.region === own.region ? 1.2 : 5);
  const near = allowed.filter((c) => c.cca3 !== cca3 && !confusableFlags(cca3).includes(c.cca3)).sort((a, b) => far(a) - far(b)).slice(0, count + 5);
  return codes(kit.mix(near).slice(0, count));
}
const choice = (kit: Kit, right: string, others: string[]) => kit.mix([right, ...others]).map(option);

type Maker = (kit: Kit) => Puzzle;
/** `named`: the answer is the name of the country itself. */
const about = (kit: Kit, kind: Kind, cca3: string, named = true) => { kit.use(cca3); return { kind, door: kit.door, cca3, answer: nameOf(cca3), fact: factOf(kit, cca3, named) }; };

const makeCookie: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(codes(OUTLINED)));
  return { ...about(kit, "cookie", cca3), ui: "pick", show: "names", picture: { type: "cookie", cca3 }, options: choice(kit, cca3, company(kit, cca3, 3, KNOWN_OUTLINED)), right: cca3, ask: { en: "Which country is this biscuit?", de: "Welches Land ist dieses Plätzchen?" } };
};
const makeBauble: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(BAUBLE_FLAGS));
  const others = kit.mix(BAUBLE_FLAGS.filter((other) => other !== cca3 && !confusableFlags(cca3).includes(other))).slice(0, 3);
  return { ...about(kit, "bauble", cca3), ui: "pick", show: "names", picture: { type: "bauble", cca3 }, options: choice(kit, cca3, others), right: cca3, ask: { en: "Whose flag is painted on this bauble?", de: "Wessen Flagge ist auf diese Kugel gemalt?" } };
};
const SPELLABLE = /^[A-ZÄÖÜ]{4,10}$/;
const makeLetters: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(codes(FAMILIAR.filter((c) => c.capital && (["en", "de"] as const).every((locale) => SPELLABLE.test(capitalLabel(c, locale).toUpperCase()) && capitalLabel(c, locale).toUpperCase() !== countryName(c, locale).toUpperCase())))));
  const word = both((locale) => capitalLabel(land(cca3), locale).toUpperCase());
  // The mixed letters must not spell the answer by accident.
  const jumble = (text: string) => { for (let i = 0; i < 20; i++) { const mixed = kit.mix([...text]).join(""); if (mixed !== text) return mixed; } return [...text].reverse().join(""); };
  const en = jumble(word.en);
  return { ...about(kit, "letters", cca3, false), ui: "letters", land: cca3, word, tiles: { en, de: word.de === word.en ? en : jumble(word.de) }, answer: capitalOf(cca3), ask: { en: "What is the capital? Tap the letters in order.", de: "Wie heißt die Hauptstadt? Tipp die Buchstaben der Reihe nach an." } };
};
/** Seven cities that do not sit on top of each other. */
function scatter(kit: Kit, frame: Frame, cities: readonly City[], count: number) {
  const gap = (frame[2] - frame[0]) * 0.09, chosen: City[] = [];
  for (const next of kit.mix(cities)) if (chosen.length < count && chosen.every((other) => Math.hypot((other.lng - next.lng) * 0.8, (other.lat - next.lat) * 1.2) > gap)) chosen.push(next);
  return chosen;
}
const makeStars: Maker = (kit) => {
  const { frame, cities } = kit.one(SKIES), shown = scatter(kit, frame, cities, 7), target = Math.floor(kit.random() * shown.length), city = shown[target];
  return { ...about(kit, "stars", city.cca3, false), ui: "stars", frame, cities: shown, target, answer: city, ask: both((l) => (l === "de" ? `Welcher Stern leuchtet über ${city.de}?` : `Which star shines over ${city.en}?`)) };
};
const makeScarf: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(SCARVES.map((scarf) => scarf.cca3))), { upright, stripes } = SCARVES.find((scarf) => scarf.cca3 === cca3)!;
  const own = [...new Set(stripes)], balls = kit.mix([...own, ...kit.mix((Object.keys(WOOL) as Wool[]).filter((wool) => !own.includes(wool))).slice(0, 5 - own.length)]);
  return { ...about(kit, "scarf", cca3), ui: "scarf", land: cca3, upright, stripes: [...stripes], balls, ask: upright ? { en: "Knit the flag, from left to right.", de: "Strick die Flagge, von links nach rechts." } : { en: "Knit the flag, from top to bottom.", de: "Strick die Flagge, von oben nach unten." } };
};
const makePost: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(GREETINGS.map((greeting) => greeting.cca3))), greeting = GREETINGS.find((entry) => entry.cca3 === cca3)!;
  const others = company(kit, cca3, 3, COUNTRIES.filter((c) => c.unMember && c.difficulty <= 3 && !greeting.not?.includes(c.cca3) && !defensibleLanguages(c).has(greeting.language.en)));
  return { ...about(kit, "post", cca3), ui: "pick", show: "names", picture: { type: "card", text: greeting.text, lang: greeting.lang }, options: choice(kit, cca3, others), right: cca3, fact: { en: `That is “Merry Christmas” in ${greeting.language.en}.`, de: `Das heißt „Frohe Weihnachten“ auf ${greeting.language.de}.` }, ask: { en: "Which country does this card come from?", de: "Aus welchem Land kommt diese Karte?" } };
};
const makeRibbons: Maker = (kit) => {
  const region = kit.one(["Europe", "Asia", "Africa", "Americas"]), pool = codes(FAMILIAR.filter((c) => c.region === region && c.capital && !capitalLabel(c, "de").includes(countryName(c, "de")) && !NO_OUTLINE.has(c.cca3)));
  const lands = kit.mix(kit.fresh(pool)).slice(0, 4);
  kit.use(...lands);
  return { kind: "ribbons", door: kit.door, ui: "ribbons", lands, capitals: kit.mix(lands), answer: { en: "Four presents, four capitals", de: "Vier Geschenke, vier Hauptstädte" }, ask: { en: "Tie each country to its capital.", de: "Verbinde jedes Land mit seiner Hauptstadt." } };
};
const COMPASS: Text[] = [{ en: "north", de: "Norden" }, { en: "north-east", de: "Nordosten" }, { en: "east", de: "Osten" }, { en: "south-east", de: "Südosten" }, { en: "south", de: "Süden" }, { en: "south-west", de: "Südwesten" }, { en: "west", de: "Westen" }, { en: "north-west", de: "Nordwesten" }];
export const directionOf = (degrees: number) => COMPASS[Math.round(degrees / 45) % 8];
const round = (km: number) => Math.round(km / 50) * 50;
const makeCompass: Maker = (kit) => {
  const from = kit.one(CITIES.filter((city) => Math.abs(city.lat) < 56)), goals = CITIES.filter((to) => { const km = kmBetween(from, to); return km > 600 && km < 4500 && turnBetween(bearing(from, to), mapBearing(from, to)) < 9; });
  if (!goals.length) return makeCompass(kit);
  const to = kit.one(goals), degrees = bearing(from, to), km = round(kmBetween(from, to));
  return { ...about(kit, "compass", to.cca3, false), ui: "compass", from, to, bearing: degrees, answer: both((l) => { const way = directionOf(degrees)[l]; return way[0].toUpperCase() + way.slice(1); }), fact: both((l) => (l === "de" ? `Von ${from.de} bis ${to.de} sind es rund ${formatNumber(km, l)} km.` : `It is about ${formatNumber(km, l)} km from ${from.en} to ${to.en}.`)), ask: both((l) => (l === "de" ? `Das Rentier steht in ${from.de}. Wo geht es nach ${to.de}?` : `The reindeer is in ${from.en}. Which way is ${to.en}?`)) };
};
const makeFlight: Maker = (kit) => {
  const to = kit.one(CITIES.filter((city) => city.lat < 56 && Math.abs(city.lat) > 3)), km = kmBetween({ lat: 90, lng: to.lng }, to), shown = both((l) => `${formatNumber(round(km), l)} km`);
  return { ...about(kit, "flight", to.cca3), ui: "flight", to, km, answer: both((l) => (l === "de" ? `${shown.de} bis ${to.de}` : `${shown.en} to ${to.en}`)), fact: both((l) => (l === "de" ? `So weit ist es vom Nordpol bis ${to.de}. Bis zum Äquator sind es ${formatNumber(10_000, l)} km.` : `That is how far it is from the North Pole to ${to.en}. The equator is ${formatNumber(10_000, l)} km away.`)), ask: both((l) => (l === "de" ? `Der Schlitten startet am Nordpol. Halte ihn über ${to.de} an.` : `The sleigh sets off at the North Pole. Stop it over ${to.en}.`)) };
};
const makeClock: Maker = (kit) => {
  const chosen: City[] = [];
  for (const city of kit.mix(CITIES)) if (chosen.length < 4 && chosen.every((other) => Math.abs(other.utc - city.utc) >= 2)) chosen.push(city);
  const items = chosen.sort((a, b) => b.utc - a.utc), first = items[0], last = items.at(-1)!;
  const hours = (l: "en" | "de", value: number) => String(value).replace(".", l === "de" ? "," : "."), note = (city: City) => both((l) => (city === first ? (l === "de" ? "zuerst" : "first") : l === "de" ? `${hours(l, first.utc - city.utc)} Std. später` : `${hours(l, first.utc - city.utc)} h later`));
  kit.use(first.cca3);
  return { kind: "clock", door: kit.door, cca3: first.cca3, ui: "order", look: "clock", items: items.map((city) => ({ id: city.en, label: city, note: note(city), cca3: city.cca3 })), shown: kit.mix(items.map((_, i) => i)), answer: first, ask: { en: "Where does Christmas begin first? Tap the cities in order.", de: "Wo beginnt Weihnachten zuerst? Tipp die Städte der Reihe nach an." }, fact: both((l) => (l === "de" ? `Wenn in ${first.de} der 25. Dezember beginnt, dauert es in ${last.de} noch ${hours(l, first.utc - last.utc)} Stunden.` : `When 25 December begins in ${first.en}, ${last.en} still has ${hours(l, first.utc - last.utc)} hours to wait.`)) };
};
const makeRoute: Maker = (kit) => {
  const routes = kit.mix(TRAILS).map(({ frame, lands }) => {
    const pairs = lands.flatMap((start) => lands.filter((goal) => goal !== start).map((goal) => [start, goal] as const)).filter(([start, goal]) => {
      const steps = stepsBetween(start, goal), length = steps.get(start) ?? 0;
      // The shortest way must stay on the piece of map that is shown.
      return length >= 3 && length <= 4 && walk(steps, start, lands) !== null;
    });
    return { frame, lands, pairs };
  }).filter(({ pairs }) => pairs.length);
  const { frame, lands, pairs } = kit.one(routes), [start, goal] = kit.one(pairs), steps = stepsBetween(start, goal), path = walk(steps, start, lands)!;
  return { ...about(kit, "route", goal), ui: "route", frame, start, goal, steps: steps.get(start)!, path, answer: both((l) => path.map((cca3) => nameOf(cca3)[l]).join(", ")), fact: undefined, ask: { en: "Cross as few borders as possible.", de: "Fahr über möglichst wenige Grenzen." } };
};
/** One of the shortest ways through the given countries, or null if there is none among them. */
function walk(steps: Map<string, number>, start: string, lands: readonly string[]): string[] | null {
  const path = [start];
  while (steps.get(path.at(-1)!)! > 0) {
    const next = land(path.at(-1)!).borders.find((cca3) => lands.includes(cca3) && steps.get(cca3) === steps.get(path.at(-1)!)! - 1);
    if (!next) return null;
    path.push(next);
  }
  return path;
}
const makeTree: Maker = (kit) => {
  const chosen: Country[] = [];
  for (const cca3 of kit.mix(kit.fresh(codes(FAMILIAR.filter((c) => !NO_OUTLINE.has(c.cca3) && c.area > 2000))))) { const c = land(cca3); if (chosen.length < 5 && chosen.every((other) => Math.max(other.area / c.area, c.area / other.area) > 1.6)) chosen.push(c); }
  const items = chosen.sort((a, b) => b.area - a.area);
  kit.use(...codes(items));
  const times = Math.round(items[0].area / items[4].area);
  return { kind: "tree", door: kit.door, cca3: items[0].cca3, ui: "order", look: "tree", items: items.map((c) => ({ id: c.cca3, cca3: c.cca3, label: nameOf(c.cca3), note: both((l) => `${formatNumber(c.area, l)} km²`) })), shown: kit.mix(items.map((_, i) => i)), answer: nameOf(items[0].cca3), ask: { en: "Decorate the tree. The largest country goes on first.", de: "Schmück den Baum. Das größte Land kommt zuerst dran." }, fact: both((l) => (l === "de" ? `Das größte der fünf Länder ist rund ${formatNumber(times, l)}-mal so groß wie das kleinste.` : `The largest of the five is about ${formatNumber(times, l)} times the size of the smallest.`)) };
};
const makeCandles: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(CANDLE_LANDS)), neighbours = land(cca3).borders;
  return { ...about(kit, "candles", cca3), ui: "candles", land: cca3, neighbours, answer: both((l) => `${neighbours.length} ${l === "de" ? "Nachbarländer" : "neighbours"}`), fact: both((l) => `${neighbours.map((code) => nameOf(code)[l]).sort((a, b) => a.localeCompare(b, l)).join(", ")}.`), ask: { en: "How many neighbours? Light a candle for each one.", de: "Wie viele Nachbarn? Zünde für jeden eine Kerze an." } };
};
const makeIntruder: Maker = (kit) => {
  const pool = (region: string) => codes(OUTLINED.filter((c) => c.region === region && !BETWEEN.has(c.cca3) && c.area > 60_000));
  const [home, away] = kit.mix(["Europe", "Asia", "Africa", "Americas"]), family = kit.mix(kit.fresh(pool(home))).slice(0, 3), cca3 = kit.one(kit.fresh(pool(away)));
  kit.use(...family);
  return { ...about(kit, "intruder", cca3), ui: "pick", show: "cookies", picture: { type: "heart" }, options: choice(kit, cca3, family), right: cca3, ask: both((l) => (l === "de" ? `Drei Plätzchen sind aus ${regionLabel(home, l)}. Welches nicht?` : `Three biscuits come from ${home === "Americas" ? "the Americas" : home}. Which one does not?`)) };
};
const makeMemory: Maker = (kit) => {
  const lands: string[] = [];
  for (const cca3 of kit.mix(kit.fresh(codes(FAMILIAR.filter((c) => countryName(c, "de").length <= 12 && countryName(c, "en").length <= 12))))) if (lands.length < 6 && !lands.some((other) => confusableFlags(other).includes(cca3))) lands.push(cca3);
  kit.use(...lands);
  return { kind: "memory", door: kit.door, ui: "memory", cards: kit.mix(lands.flatMap((cca3) => [{ land: cca3, side: "flag" as const }, { land: cca3, side: "name" as const }])), answer: { en: "Six pairs", de: "Sechs Paare" }, ask: { en: "Find the pairs of flag and country.", de: "Finde die Paare aus Flagge und Land." } };
};
/** Fewest exchanges that put a mixed row in order: its length minus the number of its cycles. */
export function fewestSwaps(tiles: readonly number[]): number {
  const seen = new Set<number>(); let cycles = 0;
  tiles.forEach((_, start) => { if (seen.has(start)) return; cycles++; for (let i = start; !seen.has(i); i = tiles[i]) seen.add(i); });
  return tiles.length - cycles;
}
const makeSwap: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(PUZZLE_FLAGS));
  let tiles = [0, 1, 2, 3, 4, 5];
  for (let i = 0; i < 40 && fewestSwaps(tiles) < 4; i++) tiles = kit.mix(tiles);
  return { ...about(kit, "swap", cca3), ui: "swap", land: cca3, tiles, swaps: fewestSwaps(tiles), ask: { en: "The flag is broken. Swap two pieces at a time.", de: "Die Flagge ist zerbrochen. Tausche immer zwei Teile." } };
};
const makeGap: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(codes(OUTLINED.filter((c) => c.borders.length >= 2 && c.area < 3_000_000 && c.borders.every((code) => !["ISR", "PSE", "UKR"].includes(code))))));
  return { ...about(kit, "gap", cca3), ui: "pick", show: "names", picture: { type: "hole", cca3 }, options: choice(kit, cca3, company(kit, cca3, 3)), right: cca3, ask: { en: "Which country has been cut out here?", de: "Welches Land wurde hier ausgestochen?" } };
};
const makeWishes: Maker = (kit) => {
  const cca3 = kit.one(kit.fresh(codes(OUTLINED.filter((c) => c.capital && officialLanguages(c).length)))), own = land(cca3), others = company(kit, cca3, 3), language = officialLanguages(own)[0];
  const count = own.borders.length, shared = others.some((other) => defensibleLanguages(land(other)).has(language));
  const clues: Text[] = [
    both((l) => (l === "de" ? `Es liegt ${inSubregion(own.subregion, l)}.` : `It is ${inSubregion(own.subregion, l)}.`)),
    count === 0 ? { en: "It has no neighbours on land.", de: "Es hat keine Nachbarn an Land." } : both((l) => (l === "de" ? `Es hat ${count === 1 ? "nur einen Nachbarn" : `${count} Nachbarn`}${own.landlocked ? " und kein Meer" : " und liegt am Meer"}.` : `It has ${count === 1 ? "just one neighbour" : `${count} neighbours`} and ${own.landlocked ? "no sea" : "lies by the sea"}.`)),
    both((l) => (l === "de" ? `Eine Amtssprache ist ${languageLabel(language, l)}${shared ? ", wie bei anderen auch" : ""}.` : `${languageLabel(language, l)} is an official language${shared ? ", as it is elsewhere" : ""}.`)),
    both((l) => (l === "de" ? `Die Hauptstadt heißt ${capitalLabel(own, l)}.` : `The capital is ${capitalLabel(own, l)}.`)),
  ];
  return { ...about(kit, "wishes", cca3), ui: "pick", show: "names", picture: { type: "wishes", clues }, options: choice(kit, cca3, others), right: cca3, ask: { en: "Which country is on the wish list?", de: "Welches Land steht auf dem Wunschzettel?" } };
};
const makeStarcount: Maker = (kit) => {
  const flag = kit.one(STAR_FLAGS), others: typeof STAR_FLAGS[number][] = [];
  for (const other of kit.mix(STAR_FLAGS)) if (others.length < 3 && other.stars !== flag.stars && others.every((entry) => entry.stars !== other.stars)) others.push(other);
  return { ...about(kit, "starcount", flag.cca3), ui: "pick", show: "flags", picture: { type: "sky", stars: flag.stars }, options: choice(kit, flag.cca3, others.map((other) => other.cca3)), right: flag.cca3, fact: flag.fact, ask: both((l) => (l === "de" ? `Auf welcher Flagge sind genau ${flag.stars} Sterne?` : `Which flag has exactly ${flag.stars} stars?`)) };
};
const makeNorth: Maker = (kit) => {
  const pairs: North["pairs"] = [], seen = new Set<City>();
  for (const a of kit.mix(CITIES)) for (const b of kit.mix(CITIES)) {
    if (pairs.length === 3 || seen.has(a) || seen.has(b)) continue;
    const gap = Math.abs(a.lat - b.lat);
    if (gap < 1.4 || gap > 8 || Math.abs(a.lng - b.lng) < 45 || land(a.cca3).region === land(b.cca3).region) continue;
    seen.add(a); seen.add(b); pairs.push({ cities: [a, b], right: a.lat > b.lat ? 0 : 1 });
  }
  return { kind: "north", door: kit.door, ui: "north", pairs, answer: both((l) => pairs.map((pair) => pair.cities[pair.right][l]).join(", ")), ask: { en: "Which city lies further north?", de: "Welche Stadt liegt weiter im Norden?" } };
};
const makeParcel: Maker = (kit) => {
  const { frame, cities } = kit.one(SKIES), city = kit.one(cities.filter((entry) => !Number.isNaN(entry.utc))), reach = Math.round(((frame[3] - frame[1]) * 111 * 0.1) / 50) * 50;
  return { ...about(kit, "parcel", city.cca3, false), ui: "parcel", frame, city, reach, answer: city, ask: both((l) => (l === "de" ? `Wirf das Paket über ${city.de} ab.` : `Drop the parcel over ${city.en}.`)) };
};
const makePlaces: Maker = (kit) => {
  const place = kit.one(PLACES);
  return { ...about(kit, "places", place.cca3), ui: "pick", show: "names", picture: { type: "sign", text: place.name }, options: choice(kit, place.cca3, kit.mix(place.among).slice(0, 3)), right: place.cca3, fact: place.fact, ask: place.ask };
};
/** Three statements about a country, one of them made up. */
const makeFib: Maker = (kit) => {
  const known = (c: Country) => c.borders.filter((code) => (getCountryByCca3(code)?.difficulty ?? 9) <= 3 && !NO_OUTLINE.has(code));
  const cca3 = kit.one(kit.fresh(codes(OUTLINED.filter((c) => c.capital && known(c).length >= 2)))), own = land(cca3), name = nameOf(cca3);
  const near = kit.mix(FAMILIAR.filter((c) => c.region === own.region && c.cca3 !== cca3 && !own.borders.includes(c.cca3) && !NO_OUTLINE.has(c.cca3)));
  const neighbour = kit.one(known(own)), size = kit.one(FAMILIAR.filter((c) => { const ratio = c.area / own.area; return c.cca3 !== cca3 && !NO_OUTLINE.has(c.cca3) && (ratio > 1.7 && ratio < 6 || ratio < 0.6 && ratio > 0.15); }));
  const topics: { yes: Text; no: Text; truth: Text }[] = [
    (() => { const right = capitalOf(cca3), wrong = capitalOf(near.find((c) => c.capital)!.cca3); return { yes: both((l) => (l === "de" ? `Die Hauptstadt ist ${right.de}.` : `The capital is ${right.en}.`)), no: both((l) => (l === "de" ? `Die Hauptstadt ist ${wrong.de}.` : `The capital is ${wrong.en}.`)), truth: both((l) => (l === "de" ? `Die Hauptstadt ist ${right.de}.` : `The capital is ${right.en}.`)) }; })(),
    (() => { const right = spoken(neighbour), far = spoken(near[1].cca3); return { yes: both((l) => (l === "de" ? `Das Land grenzt an ${right.object}.` : `It borders ${right.en}.`)), no: both((l) => (l === "de" ? `Das Land grenzt an ${far.object}.` : `It borders ${far.en}.`)), truth: both((l) => (l === "de" ? `Das Land grenzt nicht an ${far.object}.` : `It does not border ${far.en}.`)) }; })(),
    (() => { const sea = { en: "It lies by the sea.", de: "Das Land liegt am Meer." }, dry = { en: "It has no coast.", de: "Das Land hat keine Küste." }; return own.landlocked ? { yes: dry, no: sea, truth: dry } : { yes: sea, no: dry, truth: sea }; })(),
    (() => { const other = spoken(size.cca3), larger = own.area > size.area, more = both((l) => (l === "de" ? `Das Land ist größer als ${other.de}.` : `It is larger than ${other.en}.`)), less = both((l) => (l === "de" ? `Das Land ist kleiner als ${other.de}.` : `It is smaller than ${other.en}.`)); return { yes: larger ? more : less, no: larger ? less : more, truth: larger ? more : less }; })(),
  ];
  const said = kit.mix(topics).slice(0, 3), false_ = Math.floor(kit.random() * 3);
  return { ...about(kit, "fib", cca3, false), ui: "pick", show: "sentences", picture: { type: "flag", cca3 }, options: said.map((topic, i) => ({ id: String(i), label: i === false_ ? topic.no : topic.yes })), right: String(false_), answer: said[false_].truth, ask: both((l) => (l === "de" ? `${name.de}: Zwei Sätze stimmen. Welcher ist geflunkert?` : `${name.en}: two of these are true. Which one is a fib?`)) };
};
const makeFinal: Maker = (kit) => {
  const flag = (() => { const cca3 = kit.one(kit.fresh(codes(FAMILIAR.filter((c) => !NO_OUTLINE.has(c.cca3))))); return { ...about(kit, "final", cca3), ui: "pick" as const, show: "names" as const, picture: { type: "flag" as const, cca3 }, options: choice(kit, cca3, company(kit, cca3, 3)), right: cca3, ask: { en: "Which country does this flag belong to?", de: "Zu welchem Land gehört diese Flagge?" } }; })();
  const capital = (() => {
    const cca3 = kit.one(kit.fresh(codes(FAMILIAR.filter((c) => c.capital && !NO_OUTLINE.has(c.cca3))))), town = capitalOf(cca3);
    return { ...about(kit, "final", cca3), ui: "pick" as const, show: "names" as const, picture: { type: "sign" as const, text: town }, options: choice(kit, cca3, company(kit, cca3, 3)), right: cca3, ask: { en: "This is the capital of which country?", de: "Von welchem Land ist das die Hauptstadt?" } };
  })();
  const parts = [flag, makeCookie(kit) as PickPuzzle, capital, makeGap(kit) as PickPuzzle, makePost(kit) as PickPuzzle].map((part) => ({ ...part, door: kit.door }));
  return { kind: "final", door: kit.door, ui: "final", parts, answer: { en: "Five points of the star", de: "Fünf Zacken" }, ask: { en: "Five questions light the star.", de: "Fünf Fragen bringen den Stern zum Leuchten." } };
};

const MAKERS: Record<Kind, Maker> = {
  cookie: makeCookie, bauble: makeBauble, letters: makeLetters, stars: makeStars, scarf: makeScarf, post: makePost, ribbons: makeRibbons, compass: makeCompass, flight: makeFlight, clock: makeClock, route: makeRoute, tree: makeTree,
  candles: makeCandles, intruder: makeIntruder, memory: makeMemory, swap: makeSwap, gap: makeGap, wishes: makeWishes, starcount: makeStarcount, north: makeNorth, parcel: makeParcel, places: makePlaces, fib: makeFib, final: makeFinal,
};

/** Which puzzle waits behind which door. The first is easy, the last is the star, and two days in a row never feel alike. */
export function kindsOf(seed: string): Kind[] {
  const middle = KINDS.filter((kind) => kind !== "cookie" && kind !== "final");
  for (let attempt = 0; ; attempt++) {
    const order: Kind[] = ["cookie", ...seededShuffle(middle, `${seed}:kinds:${attempt}`), "final"];
    if (attempt > 400 || order.every((kind, i) => i === 0 || UI[kind] !== UI[order[i - 1]])) return order;
  }
}

/** The whole calendar of a year. Do not touch the makers or the lists in December: doors would change under the players. */
export function makeCalendar(seed: string): Puzzle[] {
  const used = new Set<string>();
  return kindsOf(seed).map((kind, i) => {
    const random = createSeededRandom(`${seed}:door:${i + 1}`);
    let turn = 0;
    const kit: Kit = {
      door: i + 1, random,
      one: (list) => list[Math.floor(random() * list.length)],
      mix: (list) => seededShuffle(list, `${seed}:door:${i + 1}:${turn++}`),
      fresh: (list) => { const left = list.filter((cca3) => !used.has(cca3)); return left.length >= 6 ? left : [...list]; },
      use: (...cca3) => cca3.forEach((code) => used.add(code)),
    };
    return MAKERS[kind](kit);
  });
}

/** At most 300 points for a door, 100 for a good try. */
export const doorPoints = (good: boolean, quality: number) => { const q = Math.min(1, Math.max(0, quality)); return Math.round(good ? 100 + 200 * q : 100 * q); };
