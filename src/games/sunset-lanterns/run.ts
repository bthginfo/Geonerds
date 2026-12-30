import { angleBetween, clamp, toVec3, wrapLng, type LatLng } from "@/components/globe/math";
import type { Recent } from "@/games/recent";
import { createSeededRandom, seededShuffle } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { SUNSET_CITIES, type SunsetCity } from "./cities";
import { altitudeAt, dayOf, sunAt, sunsetOn, type Day } from "./sun";

/** One run: twelve sunsets in the order in which they happen, once around the Earth. */
export const RUN_LENGTH = 12;

const MINUTE = 60_000;
const RAD = Math.PI / 180;

/** A city with the moment of its sunset on the day of the run. */
export interface Evening { city: SunsetCity; at: number }
export interface SunsetRound {
  answer: SunsetCity;
  options: SunsetCity[];
  /** Where the sunset line stands when the question begins. */
  from: number;
  /** Sunset in the right city. The line needs the whole time limit to get there. */
  at: number;
  /** Middle of the picture: the line on its right, every city still to choose from on its left. */
  view: LatLng;
}

interface Level {
  tier: 1 | 2 | 3;
  options: number;
  /** How long the line needs to the right city. */
  seconds: number;
  /** Minutes between the right city and the next one to choose from. */
  gap: [number, number];
  /** Minutes up to which the others may follow. */
  far: number;
  /** Degrees of longitude to the right city, and degrees on the globe between the others. */
  apart: number;
  /** Fewest minutes between two right cities, so that the line always has some way to go. */
  step: number;
}
export const LEVELS: Record<Difficulty, Level> = {
  easy: { tier: 1, options: 3, seconds: 20, gap: [50, 150], far: 240, apart: 14, step: 42 },
  medium: { tier: 2, options: 4, seconds: 18, gap: [25, 90], far: 190, apart: 3, step: 32 },
  hard: { tier: 3, options: 4, seconds: 16, gap: [7, 26], far: 75, apart: 0, step: 24 },
};

/** Every city where the sun sets on that day, in order. */
export function eveningsOf(day: Day): Evening[] {
  const all: Evening[] = [];
  for (const city of SUNSET_CITIES) {
    const at = sunsetOn(city, day);
    if (at !== null) all.push({ city, at });
  }
  return all.sort((a, b) => a.at - b.at);
}

/** A duel plays on the same day for both, wherever and whenever they play. */
export function duelDay(seed: string): Day {
  const date = new Date(Date.UTC(2027, 0, 1 + Math.floor(createSeededRandom(`${seed}:day`)() * 365)));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}
let last: { seed: string; day: Day } | null = null;
/** Practising the mistakes of a run after midnight still means the day of that run. */
export function dayOfRun(seed: string, duel: boolean, now = new Date()): Day {
  if (last?.seed !== seed) last = { seed, day: duel ? duelDay(seed) : dayOf(now) };
  return last.day;
}

/** Longitude at which the sun is setting at a latitude; null where it does not set at all. */
export function lineAt(lat: number, ms: number): number | null {
  const sun = sunAt(ms), share = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(sun.lat * RAD)) / (Math.cos(lat * RAD) * Math.cos(sun.lat * RAD));
  return Math.abs(share) < 1 ? wrapLng(sun.lng + Math.acos(share) / RAD) : null;
}

const REACH = 60;
/** Looks at the cities with the line on the right. Null when they do not fit on one side of the globe. */
function viewOf(cities: SunsetCity[], from: number): LatLng | null {
  const lats = cities.map((c) => c.lat), lat = clamp(((Math.min(...lats) + Math.max(...lats)) / 2) * 0.72, -30, 38);
  const line = lineAt(lat, from);
  if (line === null) return null;
  const west = Math.max(...cities.map((c) => wrapLng(line - c.lng)));
  // Further round only when a city would otherwise lie on the edge.
  const view = { lat, lng: wrapLng(line - clamp(west - 46, 34, 48)) }, middle = toVec3(view.lat, view.lng);
  return cities.every((c) => angleBetween(middle, toVec3(c.lat, c.lng)) < REACH * RAD) ? view : null;
}

/** East of the right city and still later: the season decides against the map. */
export const isTrap = (answer: SunsetCity, other: SunsetCity) => wrapLng(other.lng - answer.lng) > 1.5;

export interface RunOptions { recent?: Recent; /** Cities with a story of their own come up more often. */ favourites?: ReadonlySet<string> }

export function buildRun(difficulty: Difficulty, seed: string, day: Day, { recent, favourites }: RunOptions = {}): SunsetRound[] {
  const level = LEVELS[difficulty], random = createSeededRandom(`${seed}:sunset-lanterns`);
  const pool = eveningsOf(day).filter(({ city }) => city.tier <= level.tier), first = pool[0].at;
  const seen = new Set(recent?.seen), missed = new Set(recent?.missed);

  const lead = () => (68 + random() * 34) * MINUTE;
  const asked = new Map<string, number>();
  const spread = (a: SunsetCity, b: SunsetCity) => Math.abs(wrapLng(a.lng - b.lng));
  const distance = (a: SunsetCity, b: SunsetCity) => angleBetween(toVec3(a.lat, a.lng), toVec3(b.lat, b.lng)) / RAD;

  /** Everything that may stand next to a right city while the line is at `from`. */
  const rivals = (answer: Evening, from: number) => pool.filter((other) => {
    const minutes = (other.at - answer.at) / MINUTE;
    return minutes >= level.gap[0] && minutes <= level.far && spread(other.city, answer.city) >= level.apart && altitudeAt(other.city, from) > 3
      // On the easy level the map alone gives the order.
      && (difficulty !== "easy" || wrapLng(answer.city.lng - other.city.lng) > 0);
  });

  /** Picks the wrong cities: a close one first, then others that were not shown lately. */
  const choose = (answer: Evening, from: number): { cities: SunsetCity[]; view: LatLng } | null => {
    const all = rivals(answer, from);
    const weigh = (other: Evening) => random() / (1 + 1.5 * (asked.get(other.city.en) ?? 0));
    const close = all.filter((other) => (other.at - answer.at) / MINUTE <= level.gap[1]);
    const order = (list: Evening[]) => list.map((other) => ({ other, key: weigh(other) + (difficulty === "hard" && isTrap(answer.city, other.city) ? 0.55 : 0) })).sort((a, b) => b.key - a.key).map(({ other }) => other);
    const queue = [...order(close).slice(0, 3)];
    for (const start of queue) {
      const cities = [start.city];
      for (const other of order(all)) {
        if (cities.length === level.options - 1) break;
        if (cities.includes(other.city) || cities.some((c) => distance(c, other.city) < level.apart)) continue;
        if (viewOf([answer.city, ...cities, other.city], from)) cities.push(other.city);
      }
      const view = cities.length === level.options - 1 && viewOf([answer.city, ...cities], from);
      if (view) return { cities, view };
    }
    return null;
  };

  // Half by the clock, half by the number of cities: more stops where more cities lie.
  const spots = pool.filter((spot) => spot.at - first < 25 * 60 * MINUTE && choose(spot, spot.at - 80 * MINUTE)), start = spots[0].at, whole = spots[spots.length - 1].at - start;
  const place = (index: number) => 0.45 * ((spots[index].at - start) / whole) + 0.55 * (index / (spots.length - 1));
  const rounds: SunsetRound[] = [];
  let before = -Infinity;
  for (let i = 0; i < RUN_LENGTH; i++) {
    const wanted = spots.map((spot, index) => ({ spot, place: place(index) })).filter(({ spot }) => spot.at - before >= level.step * MINUTE);
    const chance = ({ en }: SunsetCity) => random() ** (1 / ((favourites?.has(en) ? 1.8 : 1) * (missed.has(en) ? 2.5 : seen.has(en) ? 0.12 : 1)));
    // First from this twelfth of the way, then from what comes after it.
    const slot = wanted.filter((entry) => entry.place >= i / RUN_LENGTH && entry.place < (i + 1) / RUN_LENGTH + 1e-9).map((entry) => ({ ...entry, key: chance(entry.spot.city) })).sort((a, b) => b.key - a.key);
    const later = wanted.filter((entry) => entry.place >= (i + 1) / RUN_LENGTH);
    for (const { spot } of [...slot, ...later]) {
      const from = Math.max(before, spot.at - lead()), others = choose(spot, from);
      if (!others) continue;
      for (const c of others.cities) asked.set(c.en, (asked.get(c.en) ?? 0) + 1);
      rounds.push({ answer: spot.city, at: spot.at, from, view: others.view, options: seededShuffle([spot.city, ...others.cities], `${seed}:${i}:options`) });
      before = spot.at;
      break;
    }
  }
  return rounds;
}
