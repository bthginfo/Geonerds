import type { Locale } from "@/lib/types";

const list = (names: readonly string[], and: string) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}` : names[0] ?? "");

export const TEXTS = {
  en: {
    ask: (region: string) => `Light up ${region}.`,
    rule: "Every country switches its neighbours too.",
    goal: (n: number) => (n === 1 ? "One tap is enough." : `${n} taps are enough.`),
    taps: (n: number) => (n === 1 ? "1 tap" : `${n} taps`),
    tapsOf: (n: number, par: number) => `${n === 1 ? "1 tap" : `${n} taps`} so far, ${par} would be the shortest way`,
    pick: "Tap a country.",
    /* Beside the name of a country, with a colon between them. */
    switches: (n: number) => `${n} lamps change`,
    next: "Next",
    undo: "Undo",
    restart: "Restart",
    hint: "Hint",
    hintCost: (points: number) => `Hint, costs ${points} points`,
    /* For screen readers. */
    lamp: (name: string, lit: boolean, neighbours: readonly string[]) => `${name}, lamp ${lit ? "lit" : "out"}, neighbours: ${list(neighbours, "and")}`,
    count: (lit: number, all: number) => `${lit} of ${all} lamps are lit.`,
    done: "All lit!",
    shortest: (n: number) => `${n === 1 ? "One tap" : `${n} taps`}: the shortest way.`,
    longer: (n: number, par: number) => `${n} taps. ${par === 1 ? "One" : par} would have been enough.`,
    helped: (n: number) => `With a hint, in ${n === 1 ? "1 tap" : `${n} taps`}.`,
    nextBoard: "Next map",
    /* For the result. */
    row: (used: number, par: number, hinted: boolean) => (hinted ? `With a hint, ${used} taps` : used <= par ? `${par === 1 ? "1 tap" : `${par} taps`}, the shortest way` : `${used} taps, shortest way ${par}`),
    perfect: "No shorter way!",
    allLit: "All the lamps are lit!",
    detail: (best: number, all: number) => (best === all ? "You found the shortest way on every map." : `You found the shortest way on ${best} of ${all} maps.`),
    share: (best: number, all: number) => `${best}/${all} by the shortest way`,
    credit: "Map: Natural Earth",
  },
  de: {
    ask: (region: string) => `Lass ${region} leuchten.`,
    rule: "Jedes Land schaltet auch seine Nachbarn um.",
    goal: (n: number) => (n === 1 ? "Ein Zug genügt." : `${n} Züge genügen.`),
    taps: (n: number) => (n === 1 ? "1 Zug" : `${n} Züge`),
    tapsOf: (n: number, par: number) => `Bisher ${n === 1 ? "1 Zug" : `${n} Züge`}, der kürzeste Weg hat ${par}`,
    pick: "Tippe auf ein Land.",
    switches: (n: number) => `${n} Lampen wechseln`,
    next: "Als Nächstes",
    undo: "Zurück",
    restart: "Von vorn",
    hint: "Tipp",
    hintCost: (points: number) => `Tipp, kostet ${points} Punkte`,
    lamp: (name: string, lit: boolean, neighbours: readonly string[]) => `${name}, Lampe ${lit ? "brennt" : "ist aus"}, Nachbarn: ${list(neighbours, "und")}`,
    count: (lit: number, all: number) => `${lit} von ${all} Lampen brennen.`,
    done: "Alles leuchtet!",
    shortest: (n: number) => `${n === 1 ? "Ein Zug" : `${n} Züge`}: der kürzeste Weg.`,
    longer: (n: number, par: number) => `${n} Züge. ${par === 1 ? "Einer hätte" : `${par} hätten`} gereicht.`,
    helped: (n: number) => `Mit Tipp in ${n === 1 ? "einem Zug" : `${n} Zügen`}.`,
    nextBoard: "Nächste Karte",
    row: (used: number, par: number, hinted: boolean) => (hinted ? `Mit Tipp, ${used} Züge` : used <= par ? `${par === 1 ? "1 Zug" : `${par} Züge`}, der kürzeste Weg` : `${used} Züge, kürzester Weg ${par}`),
    perfect: "Kürzer geht es nicht!",
    allLit: "Alle Lampen brennen!",
    detail: (best: number, all: number) => (best === all ? "Du hast auf jeder Karte den kürzesten Weg gefunden." : `Du hast auf ${best} von ${all} Karten den kürzesten Weg gefunden.`),
    share: (best: number, all: number) => `${best}/${all} auf dem kürzesten Weg`,
    credit: "Karte: Natural Earth",
  },
} satisfies Record<Locale, unknown>;

/** Better or shorter names for a few countries: first the one in sentences, then the ones that may stand on the map. */
export const OWN_NAMES: Record<Locale, Record<string, { full: string; map: readonly string[] }>> = {
  en: {
    COG: { full: "Republic of the Congo", map: ["Congo"] },
    CAF: { full: "Central African Republic", map: ["Central African Republic", "CAR"] },
    ARE: { full: "United Arab Emirates", map: ["United Arab Emirates", "UAE"] },
    BIH: { full: "Bosnia and Herzegovina", map: ["Bosnia and Herzegovina", "Bosnia-Herz."] },
  },
  de: {
    COD: { full: "DR Kongo", map: ["DR Kongo"] },
    COG: { full: "Republik Kongo", map: ["Kongo"] },
    CAF: { full: "Zentralafrikanische Republik", map: ["Zentralafrikanische Republik", "ZAR"] },
    ARE: { full: "Vereinigte Arabische Emirate", map: ["Vereinigte Arabische Emirate", "VAE"] },
    BIH: { full: "Bosnien und Herzegowina", map: ["Bosnien und Herzegowina", "Bosnien-Herz."] },
  },
};
