import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import type { Recent } from "@/games/recent";
import type { Country, Difficulty } from "@/lib/types";
import { haversineKm, sample, shuffle } from "@/lib/utils";

type Random = () => number;

/** Tiles on the table at once. A country with fourteen neighbours deals the rest as places become free. */
export const HAND = 8;

/** Countries with a common land border. */
export function neighboursOf(country: Country | undefined): Country[] {
  return country?.borders.map((code) => getCountryByCca3(code)).filter((entry): entry is Country => !!entry) ?? [];
}

type Text = { de: string; en: string };
/** Pairs where "no, they are not neighbours" would be wrong or disputed. Never a decoy, never a mistake. */
const SPECIAL: Record<string, Text> = {
  "BRA FRA": { de: "Nur Französisch-Guayana grenzt dort, das zählt hier nicht.", en: "Only French Guiana borders there, which does not count here." },
  "FRA SUR": { de: "Nur Französisch-Guayana grenzt dort, das zählt hier nicht.", en: "Only French Guiana borders there, which does not count here." },
  "FRA NLD": { de: "Nur auf der Karibikinsel Saint-Martin, das zählt hier nicht.", en: "Only on the Caribbean island of Saint Martin, which does not count here." },
  "CAN DNK": { de: "Nur auf der kleinen Hans-Insel, das zählt hier nicht.", en: "Only on tiny Hans Island, which does not count here." },
  "ESP GBR": { de: "Nur bei Gibraltar, das zählt hier nicht.", en: "Only at Gibraltar, which does not count here." },
  "CYP GBR": { de: "Nur an den britischen Militärbasen, das zählt hier nicht.", en: "Only at the British bases, which does not count here." },
  "MAR MRT": { de: "Dazwischen liegt die Westsahara, das zählt hier nicht.", en: "Western Sahara lies between them, so it does not count here." },
  "ALB SRB": { de: "Dazwischen liegt der Kosovo, das zählt hier nicht.", en: "Kosovo lies between them, so it does not count here." },
};
export const specialBorder = (a: string, b: string): Text | undefined => SPECIAL[[a, b].sort().join(" ")];

/** Every country a chain can pass through. */
export const LINKED: readonly Country[] = COUNTRIES.filter((country) => neighboursOf(country).length > 0);

const byDistance = (from: Country) => {
  const km = (to: Country) => (from.latlng && to.latlng ? haversineKm([from.latlng[1], from.latlng[0]], [to.latlng[1], to.latlng[0]]) : Infinity);
  return (a: Country, b: Country) => km(a) - km(b);
};

/**
 * Countries that do not border `country`. On easy they lie well away from it; on
 * the harder levels they are the neighbours' neighbours, which is where
 * even good players start to doubt.
 */
export function decoysFor(country: Country, difficulty: Difficulty, count: number, random: Random = Math.random): Country[] {
  const near = new Set([country.cca3, ...country.borders]);
  const others = COUNTRIES.filter((entry) => !near.has(entry.cca3) && !specialBorder(country.cca3, entry.cca3));
  const second = new Set(neighboursOf(country).flatMap((entry) => entry.borders).filter((code) => !near.has(code)));
  const ring = others.filter((entry) => second.has(entry.cca3)).sort(byDistance(country));
  const around = others.filter((entry) => entry.region === country.region && !second.has(entry.cca3)).sort(byDistance(country));
  const wanted = difficulty === "easy" ? 0 : difficulty === "medium" ? Math.ceil(count / 2) : count;
  const picked = sample(ring.slice(0, 10), wanted, random);
  const taken = new Set(picked);
  const rest = [...sample(difficulty === "easy" ? around : around.slice(0, 14), count, random), ...sample(others, count, random)].filter((entry) => !taken.has(entry));
  return [...picked, ...new Set(rest)].slice(0, count);
}

export interface Deal { tiles: string[]; queue: string[] }

/** All neighbours and some decoys; what does not fit on the table waits in the queue. */
export function dealTiles(country: Country, difficulty: Difficulty, random: Random = Math.random): Deal {
  const neighbours = shuffle(neighboursOf(country), random).map((entry) => entry.cca3);
  const decoys = decoysFor(country, difficulty, Math.max(3, Math.min(6, neighbours.length)), random).map((entry) => entry.cca3);
  const first = Math.min(neighbours.length, Math.max(4, HAND - decoys.length));
  const open = [...neighbours.slice(0, first), ...decoys].slice(0, HAND);
  const rest = [...neighbours, ...decoys].filter((code) => !open.includes(code));
  return { tiles: shuffle(open, random), queue: shuffle(rest, random) };
}

/** Puts the next waiting tile where a found neighbour lay. Two missing neighbours are always on the table while there are two. */
export function refill({ tiles, queue }: Deal, free: string, isMissing: (code: string) => boolean): Deal {
  if (!queue.length || !tiles.includes(free)) return { tiles, queue };
  const open = tiles.filter((code) => code !== free && isMissing(code)).length;
  const next = (open < 2 ? queue.find(isMissing) : undefined) ?? queue[0];
  return { tiles: tiles.map((code) => (code === free ? next : code)), queue: queue.filter((code) => code !== next) };
}

const oldestFirst = (recent: Recent | undefined) => {
  const age = new Map((recent?.seen ?? []).map((code, index) => [code, index + 1]));
  return (a: Country, b: Country) => (age.get(a.cca3) ?? 0) - (age.get(b.cca3) ?? 0);
};

/** Where the chain goes on: across a border that was found, if possible to a country of this level not asked lately. */
export function nextStop({ from, found, visited, pool, recent, random = Math.random }: {
  from: Country;
  found: ReadonlySet<string>;
  visited: ReadonlySet<string>;
  pool: readonly Country[];
  recent?: Recent;
  random?: Random;
}): Country {
  const fits = new Set(pool.map((country) => country.cca3));
  const open = (country: Country) => country.cca3 !== from.cca3 && !visited.has(country.cca3) && country.borders.length > 0;
  const across = shuffle(neighboursOf(from).filter((country) => found.has(country.cca3) && open(country)), random);
  const choice = [across.filter((country) => fits.has(country.cca3)), across, shuffle(pool.filter(open), random), shuffle(pool.filter((country) => country.cca3 !== from.cca3), random)]
    .find((list) => list.length > 0);
  return choice?.sort(oldestFirst(recent))[0] ?? from;
}
