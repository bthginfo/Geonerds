import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { sample, shuffle } from "@/lib/utils";
import { STATIONS, type StationId } from "./network";
import { bestTime, bestWay, timeBetween } from "./routes";

export interface Journey {
  start: StationId;
  /** Where the passengers live, in the order in which they sit in the row. */
  homes: StationId[];
  /** Half hours of the best possible way, computed exactly. */
  best: number;
  bestStations: StationId[];
  /** Half hours from departure until dinner. */
  budget: number;
}

export const PASSENGERS = [3, 4, 5, 6] as const;
export const TOTAL_PASSENGERS = PASSENGERS.reduce((sum, count) => sum + count, 0);

/** Where a great many people work far away from home. The first journey starts in one of the best known. */
const FIRST: readonly StationId[] = ["beijing", "shanghai", "guangzhou", "shenzhen"];
const HUBS: readonly StationId[] = [...FIRST, "hangzhou", "wuhan", "chengdu", "zhengzhou", "xian", "nanjing", "tianjin", "chongqing"];
/** The ends of the network, with the half hours they may add. At most one in a journey, and only when the player knows how it works. */
const FAR: Partial<Record<StationId, number>> = { haikou: 14, urumqi: 14, lhasa: 34 };

/** Half hours a journey should take at best: long enough to plan, short enough to keep in mind. */
const LENGTH: readonly (readonly [number, number])[] = [[8, 14], [12, 19], [16, 24], [19, 29]];

/** Time in hand on top of the best way: a share of it, at least and at most so many half hours. */
const MARGIN: Record<Difficulty, { share: readonly number[]; least: number; most: number }> = {
  easy: { share: [0.5, 0.45, 0.42, 0.4], least: 5, most: 14 },
  medium: { share: [0.32, 0.28, 0.24, 0.22], least: 3, most: 8 },
  hard: { share: [0.2, 0.17, 0.14, 0.13], least: 2, most: 5 },
};
export function budgetFor(difficulty: Difficulty, index: number, best: number): number {
  const { share, least, most } = MARGIN[difficulty];
  return best + Math.min(most, Math.max(least, Math.round(best * share[Math.min(index, share.length - 1)])));
}

/** What someone does who always drives to the nearest home. */
export function nearestFirst(start: StationId, homes: readonly StationId[]): number {
  const left = [...homes];
  let here = start, total = 0;
  while (left.length) {
    left.sort((a, b) => timeBetween(here, a) - timeBetween(here, b));
    total += timeBetween(here, left[0]);
    here = left.shift()!;
  }
  return total;
}

function journey(start: StationId, homes: StationId[], difficulty: Difficulty, index: number): Journey {
  const way = bestWay(start, homes);
  return { start, homes, best: way.halves, bestStations: way.stations, budget: budgetFor(difficulty, index, way.halves) };
}

/** How far a journey is from what makes a good one; 0 is ideal. */
function faults(start: StationId, homes: readonly StationId[], index: number): number {
  const best = bestTime(start, homes), [short, long] = LENGTH[index], more = homes.reduce((sum, home) => sum + (FAR[home] ?? 0), 0);
  let sum = Math.max(0, short - best) + Math.max(0, best - long - more);
  // From the second journey on it should pay to think: driving to the nearest home first is clearly slower.
  if (index > 0) sum += Math.max(0, best * 1.14 - nearestFirst(start, homes));
  for (const home of homes) if (timeBetween(start, home) < 2) sum += 2; // next door is no question
  return sum;
}

/** Which journey goes to one of the ends: now and then to Lhasa, otherwise once or twice to Ürümqi or Haikou. */
function farEnds(random: () => number): (StationId | undefined)[] {
  const kind = random(), [one, other]: StationId[] = random() < 0.5 ? ["urumqi", "haikou"] : ["haikou", "urumqi"];
  if (kind < 0.25) return [undefined, undefined, undefined, "lhasa"];
  if (kind < 0.7) return random() < 0.5 ? [undefined, undefined, one] : [undefined, undefined, undefined, one];
  return [undefined, undefined, one, other];
}

/**
 * Four journeys with eighteen different homes. The homes are drawn first, then
 * they change places until every journey has a good length and something to think about.
 */
export function createJourneys(difficulty: Difficulty, seed: string, recent?: Recent): Journey[] {
  const random = createSeededRandom(`${seed}:journey-home:${difficulty}`), id = (station: StationId) => station, int = (n: number) => Math.floor(random() * n);
  const stations = STATIONS.map((station) => station.id), ends = farEnds(random);
  const pool = pickFresh(stations.filter((station) => !FAR[station]), id, TOTAL_PASSENGERS - ends.filter(Boolean).length, random, recent);
  const trips = PASSENGERS.map((count, index) => {
    const end = ends[index];
    return { start: "beijing" as StationId, homes: [...pool.splice(0, count - (end ? 1 : 0)), ...(end ? [end] : [])] };
  });
  const hubFor = (index: number) => {
    const taken = new Set(trips.flatMap((trip, i) => (i === index ? [] : [trip.start]))), free = (index === 0 ? FIRST : HUBS).filter((hub) => !taken.has(hub) && !trips[index].homes.includes(hub));
    return free.length ? free[int(free.length)] : null;
  };
  trips.forEach((trip, index) => { trip.start = hubFor(index) ?? HUBS.find((hub) => !trip.homes.includes(hub))!; });
  const fault = trips.map((trip, index) => faults(trip.start, trip.homes, index));
  for (let turn = 0; turn < 700 && fault.some((value) => value > 0); turn++) {
    const a = int(trips.length), b = (a + 1 + int(trips.length - 1)) % trips.length, before = trips.map((trip) => ({ ...trip }));
    if (random() < 0.25) { const hub = hubFor(a); if (hub) trips[a].start = hub; } else {
      const i = int(trips[a].homes.length), j = int(trips[b].homes.length), [x, y] = [trips[a].homes[i], trips[b].homes[j]];
      if (FAR[x] || FAR[y] || x === trips[b].start || y === trips[a].start) continue;
      trips[a].homes = trips[a].homes.map((home, k) => (k === i ? y : home));
      trips[b].homes = trips[b].homes.map((home, k) => (k === j ? x : home));
    }
    const [fa, fb] = [faults(trips[a].start, trips[a].homes, a), faults(trips[b].start, trips[b].homes, b)];
    if (fa + fb <= fault[a] + fault[b]) { fault[a] = fa; fault[b] = fb; } else trips.splice(0, trips.length, ...before);
  }
  return trips.map((trip, index) => journey(trip.start, shuffle(trip.homes, random), difficulty, index));
}

/** Practising mistakes: only the passengers who came home late, in journeys of up to five. */
export function practiceJourneys(difficulty: Difficulty, seed: string, late: ReadonlySet<string>): Journey[] {
  const random = createSeededRandom(`${seed}:journey-home:practice`);
  const homes = shuffle(STATIONS.map((station) => station.id).filter((station) => late.has(station)), random), trains = Math.max(1, Math.ceil(homes.length / 5));
  return Array.from({ length: trains }, (_, index) => {
    const aboard = homes.filter((__, i) => i % trains === index), start = sample(HUBS.filter((hub) => !aboard.includes(hub)), 1, random)[0];
    return journey(start, aboard, difficulty, Math.min(index, PASSENGERS.length - 1));
  }).filter((trip) => trip.homes.length);
}
