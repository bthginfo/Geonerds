import { LINES, STATIONS, type StationId } from "./network";

/** Fastest ways and best orders on the railway network. Times are in half hours. */

export interface Way { stations: StationId[]; halves: number }

const SIZE = STATIONS.length;
const INDEX = new Map(STATIONS.map((station, i) => [station.id, i]));
const NEXT: { to: number; halves: number }[][] = STATIONS.map(() => []);
for (const [a, b, halves] of LINES) {
  NEXT[INDEX.get(a)!].push({ to: INDEX.get(b)!, halves });
  NEXT[INDEX.get(b)!].push({ to: INDEX.get(a)!, halves });
}
const NOBODY: ReadonlySet<StationId> = new Set();
/** Large enough that a wish for a station on the way never outweighs half an hour. */
const HALF = 64;

/** The fastest way. Of two that take equally long, the one past more of the favoured stations. */
export function fastestWay(from: StationId, to: StationId, favoured: ReadonlySet<StationId> = NOBODY): Way {
  const start = INDEX.get(from)!, goal = INDEX.get(to)!;
  const cost = new Array<number>(SIZE).fill(Infinity), halves = new Array<number>(SIZE).fill(0), before = new Array<number>(SIZE).fill(-1), done = new Array<boolean>(SIZE).fill(false);
  cost[start] = 0;
  for (;;) {
    let here = -1;
    for (let i = 0; i < SIZE; i++) if (!done[i] && cost[i] < Infinity && (here < 0 || cost[i] < cost[here])) here = i;
    if (here < 0 || here === goal) break;
    done[here] = true;
    for (const line of NEXT[here]) {
      const next = cost[here] + line.halves * HALF - (favoured.has(STATIONS[line.to].id) ? 1 : 0);
      if (next < cost[line.to]) { cost[line.to] = next; halves[line.to] = halves[here] + line.halves; before[line.to] = here; }
    }
  }
  const stations: StationId[] = [];
  for (let i = goal; i >= 0; i = before[i]) stations.unshift(STATIONS[i].id);
  return { stations, halves: halves[goal] };
}

/** Fastest time between any two stations. */
const TIMES: number[][] = STATIONS.map((_, i) => STATIONS.map((__, j) => (i === j ? 0 : NEXT[i].find((line) => line.to === j)?.halves ?? Infinity)));
for (let k = 0; k < SIZE; k++) for (let i = 0; i < SIZE; i++) for (let j = 0; j < SIZE; j++) TIMES[i][j] = Math.min(TIMES[i][j], TIMES[i][k] + TIMES[k][j]);
export const timeBetween = (a: StationId, b: StationId): number => TIMES[INDEX.get(a)!][INDEX.get(b)!];

/** Travel time of the line that joins two neighbours. */
export const lineTime = (a: StationId, b: StationId): number => NEXT[INDEX.get(a)!].find((line) => line.to === INDEX.get(b)!)!.halves;

/** Everybody gets off as soon as the train reaches their city, also when it only passes. */
export function arrivals(way: readonly StationId[], homes: readonly StationId[]): Map<StationId, number> {
  const waiting = new Set(homes), at = new Map<StationId, number>();
  let clock = 0;
  way.forEach((station, i) => {
    if (i) clock += lineTime(way[i - 1], station);
    if (waiting.delete(station)) at.set(station, clock);
  });
  return at;
}

/** Drives to the cities in this order, always the fastest way. */
export function wayThrough(start: StationId, order: readonly StationId[]): Way {
  const waiting = new Set(order), stations: StationId[] = [start];
  let halves = 0, here = start;
  for (const home of order) {
    if (!waiting.has(home)) continue;
    const way = fastestWay(here, home, waiting);
    for (const station of way.stations) waiting.delete(station);
    stations.push(...way.stations.slice(1));
    halves += way.halves;
    here = home;
  }
  return { stations, halves };
}

/**
 * All orders of up to six or so homes at once (Held and Karp): the least time
 * for every set of homes already reached and the one reached last. Of several
 * equally fast orders the one wins in which people sit in the train for less
 * time altogether, so the waiting of everybody aboard counts as a small extra.
 */
function solve(start: StationId, homes: readonly StationId[]) {
  const n = homes.length, all = (1 << n) - 1, cost = new Float64Array((1 << n) * n).fill(Infinity), before = new Int8Array((1 << n) * n).fill(-1);
  const time = homes.map((home) => homes.map((other) => timeBetween(home, other)));
  homes.forEach((home, i) => { cost[(1 << i) * n + i] = timeBetween(start, home) * (WAIT + n); });
  for (let mask = 1; mask < all; mask++) {
    let aboard = n;
    for (let rest = mask; rest; rest &= rest - 1) aboard--;
    for (let last = 0; last < n; last++) {
      const here = cost[mask * n + last];
      if (here === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (mask & (1 << next)) continue;
        const total = here + time[last][next] * (WAIT + aboard), to = (mask | (1 << next)) * n + next;
        if (total < cost[to]) { cost[to] = total; before[to] = last; }
      }
    }
  }
  let last = 0;
  for (let i = 1; i < n; i++) if (cost[all * n + i] < cost[all * n + last]) last = i;
  return { n, all, last, cost, before };
}
/** Weight of half an hour against the waiting of one passenger; far more than all the waiting can add up to. */
const WAIT = 4096;

/** The least half hours in which everybody can be home. Exact. */
export function bestTime(start: StationId, homes: readonly StationId[]): number {
  if (!homes.length) return 0;
  const { n, all, last, cost } = solve(start, homes);
  return Math.floor(cost[all * n + last] / WAIT);
}

/** The way that takes the least time. */
export function bestWay(start: StationId, homes: readonly StationId[]): Way {
  if (!homes.length) return { stations: [start], halves: 0 };
  const { n, all, last, before } = solve(start, homes), order: StationId[] = [];
  for (let mask = all, at = last; at >= 0;) { order.unshift(homes[at]); const from = before[mask * n + at]; mask &= ~(1 << at); at = from; }
  return wayThrough(start, order);
}
