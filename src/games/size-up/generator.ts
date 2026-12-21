import { geoAzimuthalEqualArea } from "d3-geo";
import type { Country, Difficulty } from "@/lib/types";
import { getCountryByCca3 } from "@/data/countries";
import raw from "@/data/size-up-shapes.json";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";

/**
 * Pure logic of "Bigger Than You Think". Every shape is a home landmass whose
 * spherical area matches the published area (see scripts/build-size-up-shapes.mjs);
 * the right answer is always the ratio of the two published areas.
 */

export const ROUNDS = 6;
export const MIN_RATIO = 1.2;
export const MAX_RATIO = 60;
/** A guess counts as "close" (a correct answer in the stats) within this factor. */
export const CLOSE_FACTOR = 1.25;
export const MAX_ROUND_POINTS = 1000;

const EARTH_RADIUS_KM = 6371.0072;
const DATA = raw as unknown as { scale: number; shapes: Record<string, { c: [number, number]; r: number[][] }> };

/** [x0, y0, x1, y1, …] per ring, in kilometres around the shape's centre, y pointing down. */
export type Rings = Float64Array[];

export interface SizeShape {
  cca3: string;
  /** As on a Mercator world map whose scale is true at the equator. */
  mercator: Rings;
  /** Equal-area, scaled so that the drawn area is exactly the published area. */
  trueSize: Rings;
  /** Mean areal exaggeration of the Mercator map for this country (1 = none). */
  inflation: number;
}

export interface SizeRound {
  small: Country;
  large: Country;
  /** Published area of `large` divided by published area of `small`. */
  ratio: number;
  /** The ratio a Mercator map suggests. */
  apparent: number;
}

export function ringsArea(rings: Rings): number {
  // Outer rings and holes have opposite winding, so the signed sum subtracts holes.
  let sum = 0;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  }
  return Math.abs(sum) / 2;
}

export function ringsBounds(rings: Rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings) for (let i = 0; i < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]);
    y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]);
  }
  return { x0, y0, x1, y1, width: x1 - x0, height: y1 - y0 };
}

/** Centres the bounding box on the origin. */
function centred(rings: Rings): Rings {
  const b = ringsBounds(rings);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return rings.map((ring) => ring.map((v, i) => (i % 2 ? v - cy : v - cx)));
}

const cache = new Map<string, SizeShape>();

export function sizeShape(cca3: string): SizeShape {
  const hit = cache.get(cca3);
  if (hit) return hit;
  const data = DATA.shapes[cca3];
  const country = getCountryByCca3(cca3);
  if (!data || !country) throw new Error(`No outline for ${cca3}`);
  const [lon0, lat0] = data.c;
  const rad = Math.PI / 180;
  const equalArea = geoAzimuthalEqualArea().rotate([-lon0, -lat0]).scale(EARTH_RADIUS_KM).translate([0, 0]).precision(0);
  const mercator: Rings = [], trueSize: Rings = [];
  for (const deltas of data.r) {
    const m = new Float64Array(deltas.length), e = new Float64Array(deltas.length);
    let x = 0, y = 0;
    for (let i = 0; i < deltas.length; i += 2) {
      x += deltas[i]; y += deltas[i + 1];
      const lon = x / DATA.scale, lat = y / DATA.scale;
      const wrapped = ((lon - lon0 + 540) % 360) - 180;
      m[i] = wrapped * rad * EARTH_RADIUS_KM;
      m[i + 1] = -Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) * EARTH_RADIUS_KM;
      const [ex, ey] = equalArea([lon, lat])!;
      e[i] = ex; e[i + 1] = ey;
    }
    mercator.push(m); trueSize.push(e);
  }
  // Rounding and simplification move the area by a fraction of a percent; the
  // drawing is scaled back so both pictures carry the published area exactly.
  const drawn = ringsArea(trueSize);
  const fix = Math.sqrt(country.area / drawn);
  const scaled = (rings: Rings) => centred(rings.map((ring) => ring.map((v) => v * fix)));
  const shape: SizeShape = { cca3, mercator: scaled(mercator), trueSize: scaled(trueSize), inflation: ringsArea(mercator) / drawn };
  cache.set(cca3, shape);
  return shape;
}

/** Outlines that leave out far-away parts; the published area covers the home country as noted. */
export const OVERSEAS_NOTE: ReadonlySet<string> = new Set(["FRA", "GBR", "DNK", "NOR", "PRT", "NZL"]);

export const SIZE_COUNTRIES: Country[] = Object.keys(DATA.shapes)
  .map((code) => getCountryByCca3(code))
  .filter((c): c is Country => Boolean(c));

const MAX_TIER: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 4 };
const RATIO_LIMIT: Record<Difficulty, number> = { easy: 14, medium: 35, hard: MAX_RATIO };

export function sizePool(difficulty: Difficulty): Country[] {
  // Easy leans on household names, plus well-known mid-size countries to have something small to drag.
  const easyExtra = new Set(["CHE", "AUT", "PRT", "CZE", "IRL", "ISL", "FIN", "SWE", "NOR", "HUN", "DNK", "CUB", "NZL", "BEL", "MDG", "MNG"]);
  return SIZE_COUNTRIES.filter((c) => c.difficulty <= MAX_TIER[difficulty] || (difficulty === "easy" && easyExtra.has(c.cca3)));
}

/** How far the world map misleads for this pair: 1 = not at all. */
export function deception(round: Pick<SizeRound, "ratio" | "apparent">): number {
  return Math.exp(Math.abs(Math.log(round.apparent / round.ratio)));
}

export function makeRound(a: Country, b: Country): SizeRound {
  const [small, large] = a.area < b.area ? [a, b] : [b, a];
  const ratio = large.area / small.area;
  return { small, large, ratio, apparent: (ratio * sizeShape(large.cca3).inflation) / sizeShape(small.cca3).inflation };
}

/** Target ratio bands per round, so a run always mixes near-equal and lopsided pairs. */
const BANDS: Record<Difficulty, [number, number][]> = {
  easy: [[1.2, 2.2], [1.8, 4], [2.5, 6], [4, 9], [6, 14], [1.4, 8]],
  medium: [[1.2, 2.2], [2, 5], [3.5, 9], [7, 16], [14, 35], [1.4, 12]],
  hard: [[1.2, 2], [1.8, 5], [4, 10], [9, 22], [20, 60], [1.3, 60]],
};

export function buildSizeRun(difficulty: Difficulty, seed: string): SizeRound[] {
  const random = createSeededRandom(`size-up:v1:${difficulty}:${seed}`);
  const pool = sizePool(difficulty);
  const bands = [...BANDS[difficulty]];
  for (let i = bands.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [bands[i], bands[j]] = [bands[j], bands[i]];
  }
  const used = new Set<string>();
  const rounds: SizeRound[] = [];
  bands.forEach(([low, high], index) => {
    // Four of the six rounds look for a pair that the world map distorts strongly.
    const wantSurprise = index % 3 !== 2;
    let best: SizeRound | null = null, bestScore = -Infinity;
    for (let attempt = 0; attempt < 400; attempt++) {
      const a = pool[Math.floor(random() * pool.length)], b = pool[Math.floor(random() * pool.length)];
      if (a === b || used.has(a.cca3) || used.has(b.cca3)) continue;
      const ratio = Math.max(a.area, b.area) / Math.min(a.area, b.area);
      if (ratio < MIN_RATIO || ratio > RATIO_LIMIT[difficulty]) continue;
      const round = makeRound(a, b);
      const inBand = ratio >= low && ratio <= high;
      const surprise = deception(round);
      const enough = !wantSurprise || surprise >= 1.7;
      if (inBand && enough) { best = round; break; }
      const quality = (inBand ? 4 : -Math.abs(Math.log(ratio / Math.sqrt(low * high)))) + (wantSurprise ? Math.min(surprise, 2) : 0);
      if (quality > bestScore) { best = round; bestScore = quality; }
    }
    if (!best) throw new Error("No pair found");
    used.add(best.small.cca3); used.add(best.large.cca3);
    rounds.push(best);
  });
  return rounds;
}

// ── Answer scale and scoring ──────────────────────────────────────────

/** Slider stops: fine steps for small ratios, coarser ones above, roughly even in relative terms. */
export const GUESS_STEPS: number[] = (() => {
  const steps: number[] = [];
  const add = (from: number, to: number, step: number) => {
    for (let i = 0; from + i * step < to - 1e-9; i++) steps.push(Math.round((from + i * step) * 10) / 10);
  };
  add(1, 3, 0.1); add(3, 6, 0.2); add(6, 12, 0.5); add(12, 30, 1); add(30, 81, 2);
  return steps;
})();

export function relativeError(guess: number, ratio: number): number {
  return Math.abs(Math.log(guess / ratio));
}

/** 0…1000 before the difficulty multiplier; the same factor off costs the same at any size. */
export function roundAccuracy(guess: number, ratio: number): number {
  if (!(guess > 0) || !(ratio > 0)) return 0;
  const error = Math.max(0, relativeError(guess, ratio) - 0.02);
  if (error > Math.log(4)) return 0;
  return Math.round(MAX_ROUND_POINTS * Math.exp(-3.2 * error));
}

export function roundPoints(guess: number, ratio: number, difficulty: Difficulty): number {
  return Math.round(roundAccuracy(guess, ratio) * DIFFICULTY_MULTIPLIER[difficulty]);
}

export function isClose(guess: number, ratio: number): boolean {
  return relativeError(guess, ratio) <= Math.log(CLOSE_FACTOR) + 1e-9;
}

export function bestStreak(flags: readonly boolean[]): number {
  let best = 0, run = 0;
  for (const ok of flags) { run = ok ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

/** One decimal below 10, whole numbers above, in the reader's locale. */
export function formatRatio(value: number, locale: string): string {
  const digits = value < 9.95 ? 1 : 0;
  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(value);
}

/** Spoiler-free line: one bar per round, taller = closer. */
export function shareBars(accuracies: readonly number[]): string {
  const bars = "▁▂▃▄▅▆▇█";
  return accuracies.map((a) => bars[Math.min(7, Math.floor((a / MAX_ROUND_POINTS) * 7.999))]).join("");
}

// ── Fill level ────────────────────────────────────────────────────────

/**
 * Heights (y) that split a shape into slices of known area, measured from the
 * bottom. Returns a function: share of the area (0…1) → y of the fill line.
 */
export function fillLevels(rings: Rings, samples = 400): (share: number) => number {
  const { y0, y1 } = ringsBounds(rings);
  const step = (y1 - y0) / samples;
  const cumulative = new Float64Array(samples + 1);
  for (let row = 0; row < samples; row++) {
    const y = y1 - (row + 0.5) * step;
    const xs: number[] = [];
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const ay = ring[j + 1], by = ring[i + 1];
        if (ay > y !== by > y) xs.push(ring[j] + ((y - ay) / (by - ay)) * (ring[i] - ring[j]));
      }
    }
    xs.sort((p, q) => p - q);
    let width = 0;
    for (let i = 0; i + 1 < xs.length; i += 2) width += xs[i + 1] - xs[i];
    cumulative[row + 1] = cumulative[row] + width;
  }
  const total = cumulative[samples] || 1;
  return (share) => {
    if (share <= 0) return y1;
    if (share >= 1) return y0;
    const target = share * total;
    let low = 0, high = samples;
    while (high - low > 1) { const mid = (low + high) >> 1; if (cumulative[mid] <= target) low = mid; else high = mid; }
    const part = (target - cumulative[low]) / Math.max(1e-9, cumulative[high] - cumulative[low]);
    return y1 - (low + part) * step;
  };
}
