import type { Locale } from "@/lib/types";

/** Exact below 100 kilometres, then to the nearest ten. */
export const roughKm = (km: number) => (km < 100 ? Math.max(1, Math.round(km)) : Math.round(km / 10) * 10);

/** Number and unit stay together at the end of a line. */
const distance = (km: number, locale: Locale) => `${roughKm(km).toLocaleString(locale === "de" ? "de-DE" : "en-GB")}\u00a0km`;

/** Everything the game says, except its name and rules (messages.ts) and what belongs to a couple (couples.ts). */
export const TEXTS = {
  en: {
    km: (km: number) => distance(km, "en"),
    globe: "A paper globe. Drag to turn it, tap to place your heart.",
    question: (a: string, b: string) => `Where is the middle between ${a} and ${b}?`,
    tap: "Tap the point halfway between them",
    move: "Tap elsewhere to move your heart",
    keys: "Turn with the arrow keys, place the heart with Enter",
    keysAgain: "Press Enter again to meet here",
    meet: "Meet here",
    zoomIn: "Zoom in", zoomOut: "Zoom out",
    credit: "Map: Natural Earth",
    placed: (lat: string, lng: string) => `Your heart stands at ${lat}, ${lng}.`,
    north: "north", south: "south", east: "east", west: "west",
    couple: (a: string, b: string) => `${a} and ${b}`,
    bear: "Polar bear", penguin: "Penguin", northPole: "North Pole", southPole: "South Pole",

    spot: "Right in the middle!",
    right: (km: string) => `Right, ${km} off`,
    wrong: (km: string) => `${km} off the middle`,
    off: (km: string) => `${km} off the middle`,
    exact: "Right in the middle",
    they: (where: string) => `They meet ${where}.`,
    from: (km: string, place: string) => `, ${km} from ${place}`,
    close: (place: string) => `, close to ${place}`,
    since: (year: number) => `Twin cities since ${year}.`,
    flat: (north: boolean) => `On a flat map your heart would sit well, but on the globe the shortest way bends ${north ? "north" : "south"}.`,

    equatorSpot: "Right on the equator!",
    onEquator: "Right on the equator",
    equatorRight: (km: string) => `Right, ${km} from the equator`,
    equatorWrong: (km: string) => `${km} from the equator`,
    equator: "Every point on the equator is equally far from both poles: about 10,000\u00a0km. So all of them are right.",
    never: "In the wild the two never meet: polar bears live in the Arctic, penguins almost only in the southern half of the world.",
  },
  de: {
    km: (km: number) => distance(km, "de"),
    globe: "Ein Globus aus Papier. Zieh, um ihn zu drehen, und tippe, um dein Herz zu setzen.",
    question: (a: string, b: string) => `Wo liegt die Mitte zwischen ${a} und ${b}?`,
    tap: "Tippe auf den Punkt genau zwischen beiden",
    move: "Tippe woandershin, um dein Herz zu versetzen",
    keys: "Mit den Pfeiltasten drehen, mit Enter das Herz setzen",
    keysAgain: "Noch einmal Enter: Hier treffen sie sich",
    meet: "Hier treffen",
    zoomIn: "Vergrößern", zoomOut: "Verkleinern",
    credit: "Karte: Natural Earth",
    placed: (lat: string, lng: string) => `Dein Herz steht bei ${lat}, ${lng}.`,
    north: "Nord", south: "Süd", east: "Ost", west: "West",
    couple: (a: string, b: string) => `${a} und ${b}`,
    bear: "Eisbär", penguin: "Pinguin", northPole: "Nordpol", southPole: "Südpol",

    spot: "Genau in der Mitte!",
    right: (km: string) => `Richtig, ${km} daneben`,
    wrong: (km: string) => `${km} neben der Mitte`,
    off: (km: string) => `${km} neben der Mitte`,
    exact: "Genau in der Mitte",
    they: (where: string) => `Sie treffen sich ${where}.`,
    from: (km: string, place: string) => `, ${km} von ${place}`,
    close: (place: string) => `, ganz nah bei ${place}`,
    since: (year: number) => `Partnerstädte seit ${year}.`,
    flat: (north: boolean) => `Auf einer flachen Karte läge dein Herz gut, aber auf dem Globus biegt sich der kürzeste Weg nach ${north ? "Norden" : "Süden"}.`,

    equatorSpot: "Genau auf dem Äquator!",
    onEquator: "Genau auf dem Äquator",
    equatorRight: (km: string) => `Richtig, ${km} vom Äquator`,
    equatorWrong: (km: string) => `${km} vom Äquator entfernt`,
    equator: "Jeder Punkt am Äquator ist von beiden Polen gleich weit entfernt: rund 10.000\u00a0km. Deshalb sind alle richtig.",
    never: "In freier Wildbahn treffen sich die beiden nie: Eisbären leben in der Arktis, Pinguine fast nur auf der Südhalbkugel.",
  },
} satisfies Record<Locale, unknown>;
