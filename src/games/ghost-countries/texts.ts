import type { Locale } from "@/lib/types";
import type { Wind } from "./compass";

type ByWind = Record<Wind, string>;
const EN_FURTHER: ByWind = { n: "north", ne: "north-east", e: "east", se: "south-east", s: "south", sw: "south-west", w: "west", nw: "north-west" };
const DE_FURTHER: ByWind = { n: "Norden", ne: "Nordosten", e: "Osten", se: "Südosten", s: "Süden", sw: "Südwesten", w: "Westen", nw: "Nordwesten" };

const en = {
  /** What the ghost says. */
  was: (name: string, we: boolean) => (we ? `We were ${name}.` : `I was ${name}.`),
  ask: {
    name: (we: boolean): string => (we ? "Where is our home today?" : "Where is my home today?"),
    place: (we: boolean): string => (we ? "Which country are we in today?" : "Which country am I in today?"),
    capital: (): string => "Where was my capital?",
  },
  askMany: (n: number) => `Find ${n} countries of today.`,
  leftOf: (left: number, all: number) => `${left} of ${all} countries still to find.`,
  firstTap: "Find the country on the map and tap it.",
  firstPractice: "Take your time: in practice the oil never runs out.",
  last: (oil: number) => `The last ghost is the biggest. You have ${oil} drops of oil.`,
  zoomed: "Zoomed in. Now tap the exact spot.",

  /** What it says to a tap. */
  no: (country: string) => `${country}? No, not there.`,
  noFurther: (country: string, wind: Wind) => `${country}? No, further ${EN_FURTHER[wind]}.`,
  noClose: (country: string, wind: Wind) => `${country}? Close! A little further ${EN_FURTHER[wind]}.`,
  yes: (country: string, left: number) => `${country}, yes! ${left} to go.`,
  also: (country: string, left: number) => `${country} belonged to it too. Still ${left} to find.`,
  alreadyFound: (country: string) => `You have already found ${country}.`,
  alreadyWrong: (country: string) => `It wasn’t ${country}.`,
  /** Only spoken: everybody else sees the lantern. */
  oilLeft: (left: number) => (left === 1 ? "One drop of oil left." : `${left} drops of oil left.`),
  oil: (left: number, most: number) => `Lantern: ${left} of ${most} drops of oil`,

  home: "Home at last!",
  homeLate: "Home, the long way round",
  dark: "The lantern is empty",
  /** Over the result, when all ghosts are home but not every tap was right. */
  allHome: "All home at last!",
  list: (names: readonly string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names),
  foundMany: (n: number) => `${n} countries found`,
  missing: (names: string) => `Still missing: ${names}`,
  missingMany: (n: number) => `${n} countries were still missing`,
  manyCountries: (n: number, first: string, last: string) => `${n} countries, from ${first} to ${last}`,

  map: "Map of today. Choose a country with the arrow keys, tap it with Enter.",
  land: (i: number, n: number, part: Wind | null) => `Country ${i} of ${n}, ${part ? `in the ${EN_FURTHER[part]}` : "in the middle"}`,
  landFound: (country: string) => `${country}, found`,
  landWrong: (country: string) => `${country}, not this one`,
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  credit: "Map: Natural Earth",
  overseas: { guiana: "French Guiana (France)", islands: "France (overseas)" },
};

const de: typeof en = {
  was: (name, we) => (we ? `Wir waren ${name}.` : `Ich war ${name}.`),
  ask: {
    name: (we) => (we ? "Wo sind wir heute zu Hause?" : "Wo bin ich heute zu Hause?"),
    place: (we) => (we ? "In welchem Land liegen wir heute?" : "In welchem Land liege ich heute?"),
    capital: () => "Wo lag meine Hauptstadt?",
  },
  askMany: (n) => `Finde ${n} Länder von heute.`,
  leftOf: (left, all) => `Noch ${left} von ${all} Ländern.`,
  firstTap: "Such das Land auf der Karte und tippe darauf.",
  firstPractice: "Lass dir Zeit: Beim Üben geht das Öl nie aus.",
  last: (oil) => `Der letzte Geist ist der größte. Du hast ${oil} Tropfen Öl.`,
  zoomed: "Herangezoomt. Tippe jetzt genau hin.",

  no: (country) => `${country}? Nein, dort nicht.`,
  noFurther: (country, wind) => `${country}? Nein, weiter nach ${DE_FURTHER[wind]}.`,
  noClose: (country, wind) => `${country}? Fast! Ein Stück nach ${DE_FURTHER[wind]}.`,
  yes: (country, left) => `${country}, ja! Noch ${left}.`,
  also: (country, left) => `${country} gehörte auch dazu. Gesucht: noch ${left}.`,
  alreadyFound: (country) => `${country} hast du schon gefunden.`,
  alreadyWrong: (country) => `${country} war es nicht.`,
  oilLeft: (left) => (left === 1 ? "Noch ein Tropfen Öl." : `Noch ${left} Tropfen Öl.`),
  oil: (left, most) => `Laterne: ${left} von ${most} Tropfen Öl`,

  home: "Endlich zu Hause!",
  homeLate: "Zu Hause, mit Umwegen",
  dark: "Die Laterne ist leer",
  allHome: "Alle wieder zu Hause!",
  list: (names) => new Intl.ListFormat("de-DE", { type: "conjunction" }).format(names),
  foundMany: (n) => `${n} Länder gefunden`,
  missing: (names) => `Es fehlten noch: ${names}`,
  missingMany: (n) => `Es fehlten noch ${n} Länder`,
  manyCountries: (n, first, last) => `${n} Länder, von ${first} bis ${last}`,

  map: "Karte von heute. Wähle ein Land mit den Pfeiltasten und tippe es mit Enter an.",
  land: (i, n, part) => `Land ${i} von ${n}, ${part ? `im ${DE_FURTHER[part]}` : "in der Mitte"}`,
  landFound: (country) => `${country}, gefunden`,
  landWrong: (country) => `${country}, nicht dieses`,
  zoomIn: "Vergrößern",
  zoomOut: "Verkleinern",
  credit: "Karte: Natural Earth",
  overseas: { guiana: "Französisch-Guayana (Frankreich)", islands: "Frankreich (Übersee)" },
};

export const TEXTS: Record<Locale, typeof en> = { en, de };
