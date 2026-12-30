import { angleBetween, slerp, toLatLng, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { getCountryByCca3 } from "@/data/countries";
import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { shuffle } from "@/lib/utils";
import { continentsOf, POOLS, TINY } from "./pool";
import { POWDERS } from "./powders";

/** Countries of a full run. */
export const RUN = 15;
/** Bowls that stand open at the same time. */
export const BOWLS = 3;
/** Two countries this close (radians) can be hit from one view. */
export const ONE_VIEW = (62 * Math.PI) / 180;
/** At most this many islands and microstates of a dot's size in a hard run. */
const MAX_TINY = 4;
const MAX_PER_CONTINENT = 6;

export interface Plan {
  /** The countries in the order in which they move up. */
  codes: string[];
  /** Order in which powders are preferred. */
  powders: number[];
  /** Where the globe faces at the start: between two of the first countries, on neither. */
  start: LatLng;
}

const spot = (code: string): Vec3 => { const [lat, lng] = getCountryByCca3(code)!.latlng!; return toVec3(lat, lng); };

/** 1 for the same place, near 0 across an ocean. Neighbours should not get the same powder. */
export const closeness = (a: string, b: string): number => Math.exp(-angleBetween(spot(a), spot(b)) / 0.25);

/** How well an order suits the idea of the game: among three open bowls two go together, the third asks for a turn. */
export function planScore(places: readonly Vec3[]): number {
  let score = 0;
  for (let i = 0; i + 2 < places.length; i++) {
    const gaps = [[0, 1], [1, 2], [0, 2]].map(([a, b]) => angleBetween(places[i + a], places[i + b])).sort((a, b) => a - b);
    if (gaps[0] < ONE_VIEW) score += 1;
    if (gaps[2] < ONE_VIEW * 0.7) score -= 0.6;
    // Next-door neighbours would make the second throw a formality.
    if (gaps[0] < 0.12) score -= 0.4;
  }
  return score;
}

/** Everything a run asks for. The same seed gives the same run, whatever the player does. */
export function planRun(seed: string, difficulty: Difficulty, recent?: Recent): Plan {
  const random = createSeededRandom(`${seed}:powder-planet:${difficulty}`), pool = POOLS[difficulty];
  const wish = pickFresh(pool, (code) => code, pool.length, random, recent), picked: string[] = [];
  // Fresh countries first: pickFresh shuffles them in, so take those not seen lately before the others.
  const seen = new Set(recent?.seen), missed = new Set(recent?.missed);
  const again = wish.filter((code) => missed.has(code)).slice(0, 3), order = [...again, ...wish.filter((code) => !seen.has(code)), ...wish.filter((code) => seen.has(code)).sort((a, b) => recent!.seen.indexOf(a) - recent!.seen.indexOf(b))];
  for (const strict of [true, false]) {
    for (const code of order) {
      if (picked.length >= RUN) break;
      if (picked.includes(code)) continue;
      const home = continentsOf(code)[0];
      if (strict && ((TINY.has(code) && picked.filter((other) => TINY.has(other)).length >= MAX_TINY) || picked.filter((other) => continentsOf(other)[0] === home).length >= MAX_PER_CONTINENT)) continue;
      picked.push(code);
    }
  }
  let codes = picked, best = -Infinity;
  for (let i = 0; i < 40; i++) {
    const order = shuffle(picked, random), score = planScore(order.map(spot));
    if (score > best) { best = score; codes = order; }
  }
  return { codes, powders: shuffle(Array.from({ length: POWDERS }, (_, i) => i), random), start: startOf(codes) };
}

export function startOf(codes: readonly string[]): LatLng {
  const [a, b, c] = codes.slice(0, BOWLS).map(spot);
  if (!b) { const { lat, lng } = toLatLng(a); return { lat: lat * 0.5, lng: lng - 34 }; }
  const pairs = c ? [[a, b], [b, c], [a, c]] : [[a, b]], [x, y] = pairs.sort((p, q) => angleBetween(p[0], p[1]) - angleBetween(q[0], q[1]))[0];
  const middle = toLatLng(slerp(x, y, 0.5)), apart = angleBetween(x, y);
  // Close together: stand a little aside, so that the first country is not simply in the middle.
  const lng = apart < 0.5 ? middle.lng + 22 : middle.lng;
  return { lat: Math.max(-50, Math.min(50, middle.lat * 0.8)), lng };
}
