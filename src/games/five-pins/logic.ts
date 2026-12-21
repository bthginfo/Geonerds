import { distanceKm, type LatLng } from "@/components/globe/math";
import { createSeededRandom } from "@/lib/random";
import { PIN_PLACES, type PinPlace } from "./places";

export const PIN_MULTIPLIERS = [1, 1, 1, 2, 3] as const;
export const PINS_PER_RUN = PIN_MULTIPLIERS.length;
export const MAX_TOTAL = PIN_MULTIPLIERS.reduce<number>((sum, m) => sum + m * 100, 0);
/** A pin at or above this many points counts as found (about 700 km). */
export const HIT_POINTS = 70;
/** A daily board counts as solved from half of all points. */
export const SOLVED_TOTAL = MAX_TOTAL / 2;

const PERFECT_KM = 30;
const FALLOFF_KM = 1900;

/** 100 points up to 30 km off, then a smooth decline: 500 km → 78, 2,000 km → 35, 5,000 km → 7. */
export function pinPoints(km: number): number {
  if (!Number.isFinite(km)) return 0;
  return Math.round(100 * Math.exp(-Math.max(0, km - PERFECT_KM) / FALLOFF_KM));
}

export function scorePin(guess: LatLng, place: LatLng, index: number) {
  const km = distanceKm(guess, place), points = pinPoints(km);
  return { km, points, total: points * PIN_MULTIPLIERS[index] };
}

/** Difficulty of each slot; the doubled and tripled pins are the hard ones. */
const SLOT_TIERS: readonly (readonly number[])[] = [[1], [1], [2], [2, 3], [3]];

/** Daily boards rotate through quarters of the list, so nothing returns within four days. */
export const DAILY_POOLS = 4;
export function dailyPool(dayNumber: number): PinPlace[] {
  const slot = ((dayNumber % DAILY_POOLS) + DAILY_POOLS) % DAILY_POOLS;
  return PIN_PLACES.filter((_, index) => index % DAILY_POOLS === slot);
}

/** Five places, easy to hard, on at least four continents, never two close together. */
export function generatePins(seed: string, pool: readonly PinPlace[] = PIN_PLACES): PinPlace[] {
  const random = createSeededRandom(seed);
  let best: PinPlace[] = [], bestScore = -1;
  for (let attempt = 0; attempt < 60; attempt++) {
    const picks: PinPlace[] = [];
    for (const tiers of SLOT_TIERS) {
      const options = pool.filter((p) => tiers.includes(p.tier) && picks.every((q) => distanceKm(p, q) > 1500));
      if (options.length) picks.push(options[Math.floor(random() * options.length)]);
    }
    if (picks.length < PINS_PER_RUN) continue;
    const continents = new Set(picks.map((p) => p.continent)).size, kinds = new Set(picks.map((p) => p.kind)).size;
    if (continents >= 4 && kinds >= 2) return picks;
    const score = continents * 2 + kinds;
    if (score > bestScore) { best = picks; bestScore = score; }
  }
  return best;
}

/** One coloured circle per pin, from spot-on to far away. */
export function pinEmoji(points: number): string {
  return points >= 90 ? "🎯" : points >= HIT_POINTS ? "🟢" : points >= 40 ? "🟡" : points >= 15 ? "🟠" : "🔴";
}

export function shareLine(points: readonly number[], total: number): string {
  return `${points.map(pinEmoji).join("")} ${total}/${MAX_TOTAL}`;
}
