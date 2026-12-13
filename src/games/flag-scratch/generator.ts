import palettes from "@/data/flag-palettes.json";
import ratios from "@/data/flag-ratios.json";
import { COUNTRIES, poolForDifficulty } from "@/data/countries";
import { confusableFlags } from "@/games/flags/confusable";
import type { Country, Difficulty } from "@/lib/types";
import { createSeededRandom, seededShuffle } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";

export const SCRATCH_FLAGS_PER_RUN = 5;
/** Reveal-spot steps available per flag. */
export const SCRATCH_SPOTS_PER_FLAG = 14;
/** Scratch brush radius in units of the flag width. */
export const SCRATCH_BRUSH_RADIUS = 0.045;
export const SCRATCH_MIN_POINTS = 50;

const RATIOS = ratios as Record<string, number>;
const PALETTES = palettes as unknown as Record<string, { colors: { hex: string; share: number }[] }>;

/** A circle in normalised flag coordinates: x, y in [0, 1] of width/height, r in units of the width. */
export interface ScratchSpot { x: number; y: number; r: number }

export interface ScratchRound {
  answer: Country;
  options: Country[];
  ratio: number;
  spots: ScratchSpot[];
}

export function flagRatio(flag: string): number {
  const ratio = RATIOS[flag];
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1.5;
}

/** Pool for a difficulty, limited to flags we can draw at their true proportions. */
export function scratchPool(difficulty: Difficulty): Country[] {
  return poolForDifficulty(difficulty).filter((country) => Number.isFinite(RATIOS[country.flag]) && PALETTES[country.flag]);
}

// ── Flag look-alike ranking ─────────────────────────────────────────

type Rgb = [number, number, number];
const paletteCache = new Map<string, { rgb: Rgb; share: number }[]>();

function paletteOf(flag: string) {
  let palette = paletteCache.get(flag);
  if (!palette) {
    const colors = (PALETTES[flag]?.colors ?? []).filter((color) => color.share >= 0.03);
    const total = colors.reduce((sum, color) => sum + color.share, 0) || 1;
    palette = colors.map((color) => ({
      rgb: [1, 3, 5].map((offset) => parseInt(color.hex.slice(offset, offset + 2), 16)) as Rgb,
      share: color.share / total,
    }));
    paletteCache.set(flag, palette);
  }
  return palette;
}

function colorDistance(a: Rgb, b: Rgb): number {
  // Cheap perceptual weighting ("redmean").
  const mean = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + mean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - mean) / 256) * db * db);
}

function directedDistance(from: string, to: string): number {
  const a = paletteOf(from);
  const b = paletteOf(to);
  if (!a.length || !b.length) return 1000;
  return a.reduce((sum, color) => sum + color.share * Math.min(...b.map((other) => colorDistance(color.rgb, other.rgb))), 0);
}

/** Lower is more alike: colour palettes (both directions) plus a small shape penalty. */
export function flagDistance(a: string, b: string): number {
  const shape = Math.abs(Math.log(flagRatio(a) / flagRatio(b))) * 60;
  return (directedDistance(a, b) + directedDistance(b, a)) / 2 + shape;
}

/**
 * Three distractors that look like the answer. Hard leads with the curated
 * look-alike groups (Chad/Romania, Indonesia/Monaco …); all levels then fill
 * from the closest colour palettes inside the difficulty's pool.
 */
export function pickDistractors(answer: Country, pool: readonly Country[], difficulty: Difficulty, seed: string): Country[] {
  const candidates = pool.filter((country) => country.cca3 !== answer.cca3);
  const byCca3 = new Map(candidates.map((country) => [country.cca3, country]));
  const distance = new Map(candidates.map((country) => [country.cca3, flagDistance(answer.flag, country.flag)]));
  const ranked = [...candidates].sort((a, b) => distance.get(a.cca3)! - distance.get(b.cca3)! || a.cca3.localeCompare(b.cca3));
  const picked: Country[] = [];
  const add = (country: Country | undefined) => {
    if (country && picked.length < 3 && !picked.some((other) => other.cca3 === country.cca3)) picked.push(country);
  };
  if (difficulty !== "easy") {
    const lookalikes = seededShuffle(confusableFlags(answer.cca3).map((code) => byCca3.get(code)).filter((country): country is Country => Boolean(country)), `${seed}:lookalikes`);
    for (const country of lookalikes.slice(0, difficulty === "hard" ? 3 : 1)) add(country);
  }
  const shortlist = difficulty === "easy" ? 9 : difficulty === "medium" ? 7 : 5;
  for (const country of seededShuffle(ranked.slice(0, shortlist), `${seed}:similar`)) add(country);
  for (const country of ranked) add(country);
  return picked;
}

// ── Reveal spots ────────────────────────────────────────────────────

/**
 * Deterministic reveal steps for one flag: circles of varied size at varied
 * positions, spread out so early steps rarely land on top of each other.
 */
export function generateSpots(seed: string, ratio: number, count = SCRATCH_SPOTS_PER_FLAG): ScratchSpot[] {
  const random = createSeededRandom(`${seed}:spots`);
  const spots: ScratchSpot[] = [];
  for (let index = 0; index < count; index++) {
    let best: ScratchSpot | null = null;
    let bestGap = -Infinity;
    for (let attempt = 0; attempt < 12; attempt++) {
      const r = 0.045 + random() * 0.065;
      const candidate = { x: 0.06 + random() * 0.88, y: 0.08 + random() * 0.84, r };
      // Gap to the nearest existing spot edge, measured in width units.
      const gap = spots.reduce((min, spot) => Math.min(min, Math.hypot(candidate.x - spot.x, (candidate.y - spot.y) / ratio) - candidate.r - spot.r), 1);
      if (gap > bestGap) { best = candidate; bestGap = gap; }
      if (gap > 0.02) break;
    }
    spots.push(best!);
  }
  return spots;
}

// ── Run ─────────────────────────────────────────────────────────────

export function buildScratchRun(difficulty: Difficulty, seed: string, count = SCRATCH_FLAGS_PER_RUN): ScratchRound[] {
  const pool = scratchPool(difficulty);
  const distractorPool = difficulty === "hard" ? COUNTRIES.filter((country) => Number.isFinite(RATIOS[country.flag]) && PALETTES[country.flag]) : pool;
  return seededShuffle(pool, `${seed}:flag-scratch:targets`).slice(0, count).map((answer) => {
    const ratio = flagRatio(answer.flag);
    const distractors = pickDistractors(answer, distractorPool, difficulty, `${seed}:flag-scratch:${answer.cca3}`);
    return {
      answer,
      ratio,
      options: seededShuffle([answer, ...distractors], `${seed}:flag-scratch:${answer.cca3}:options`),
      spots: generateSpots(`${seed}:flag-scratch:${answer.cca3}`, ratio),
    };
  });
}

// ── Scoring and coverage ────────────────────────────────────────────

/** round(1000 × (1 − revealed)^1.3 × multiplier), at least 50 when correct; 0 when wrong. */
export function scratchScore(revealed: number, correct: boolean, difficulty: Difficulty): number {
  if (!correct) return 0;
  const hidden = 1 - Math.min(1, Math.max(0, Number.isFinite(revealed) ? revealed : 1));
  return Math.max(SCRATCH_MIN_POINTS, Math.round(1000 * hidden ** 1.3 * DIFFICULTY_MULTIPLIER[difficulty]));
}

/**
 * Share of a scratch layer that is uncovered, from its RGBA pixels. Samples
 * every `step`-th pixel in both directions; alpha below half counts as revealed.
 */
export function revealedFraction(rgba: ArrayLike<number>, width: number, height: number, step = 1): number {
  const stride = Math.max(1, Math.floor(step));
  let samples = 0;
  let revealed = 0;
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      samples++;
      if (rgba[(y * width + x) * 4 + 3] < 128) revealed++;
    }
  }
  return samples ? revealed / samples : 0;
}

/** Whole percent for display; never shows 0 % once something is uncovered, nor 100 % before everything is. */
export function displayPercent(fraction: number): number {
  const pct = Math.round(fraction * 100);
  if (fraction > 0 && pct === 0) return 1;
  if (fraction < 1 && pct === 100) return 99;
  return pct;
}

export interface ScratchOutcome { cca3: string; correct: boolean; revealed: number; points: number }

export function scratchShareText(header: string, outcomes: readonly ScratchOutcome[], totalLine: string): string {
  const lines = outcomes.map((outcome) => outcome.correct ? `🟩 ${displayPercent(outcome.revealed)}%` : "🟥 —");
  return [header, ...lines, totalLine, "geo-nerds.com"].join("\n");
}
