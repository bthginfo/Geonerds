/**
 * Rare Finds scoring. Pure functions shared by the game and its tests.
 *
 * A valid answer scores round(100 × (1 − share)), never less than 10. `share`
 * blends two sources: a dataset estimate from the country's difficulty tier
 * (tier 1 → 60 %, 2 → 45 %, 3 → 30 %, 4 → 15 %) counts like PRIOR_ANSWERS
 * imaginary answers, and every real answer given today (the player's own
 * included) counts as one. So real answers matter from the first one and
 * dominate as they grow. Without live data (Endless, Practice, challenges,
 * offline) only the estimate is used: 40, 55, 70 or 85 points.
 */

export const MAX_PROMPT_POINTS = 100;
export const MIN_VALID_POINTS = 10;
/** Weight of the dataset estimate, in answers. */
export const PRIOR_ANSWERS = 8;

/** Where a prompt's points came from. */
export type RaritySource = "live" | "estimated" | "offline";

export interface AnswerCount {
  /** Answers for the player's country, their own included. */
  count: number;
  /** All answers to the prompt, the player's own included. */
  total: number;
}

function cleanCount({ count, total }: AnswerCount): AnswerCount {
  const safeTotal = Math.max(1, Math.floor(total));
  return { total: safeTotal, count: Math.min(safeTotal, Math.max(1, Math.floor(count))) };
}

/** Fraction (0–1) of today's real answers that picked the player's country. */
export function rarityShare(answer: AnswerCount): number {
  const { count, total } = cleanCount(answer);
  return count / total;
}

/** Dataset estimate from a country's difficulty tier (1 well-known … 4 obscure). */
export function rarityFallback(tier: number): number {
  const clamped = Math.min(4, Math.max(1, Math.round(tier)));
  return 40 + 15 * (clamped - 1);
}

/** Expected share behind that estimate. */
export function priorShare(tier: number): number {
  return 1 - rarityFallback(tier) / MAX_PROMPT_POINTS;
}

/** How much of the score comes from real answers (0–1). */
export function liveWeight(total: number): number {
  const answers = Math.max(0, Math.floor(total));
  return answers / (answers + PRIOR_ANSWERS);
}

/** Real answers mixed with the estimate. */
export function blendedShare(answer: AnswerCount, tier: number): number {
  const { count, total } = cleanCount(answer);
  return (count + PRIOR_ANSWERS * priorShare(tier)) / (total + PRIOR_ANSWERS);
}

export function livePoints(answer: AnswerCount, tier: number): number {
  return Math.max(MIN_VALID_POINTS, Math.round(MAX_PROMPT_POINTS * (1 - blendedShare(answer, tier))));
}

export interface ScoredAnswer {
  points: number;
  source: RaritySource;
  /** Share of today's real answers (0–1), when the server could be reached. */
  share: number | null;
}

/**
 * Scores one answer.
 * - `live: false` (Endless, Practice, challenges): always the estimate.
 * - `live: true` with no distribution: the server could not be reached.
 */
export function scoreAnswer(opts: { valid: boolean; tier: number; live: boolean; distribution?: AnswerCount | null }): ScoredAnswer {
  const { valid, tier, live, distribution } = opts;
  if (!live) return { points: valid ? rarityFallback(tier) : 0, source: "estimated", share: null };
  if (!distribution) return { points: valid ? rarityFallback(tier) : 0, source: "offline", share: null };
  return {
    points: valid ? livePoints(distribution, tier) : 0,
    source: "live",
    share: distribution.total > 0 ? rarityShare(distribution) : null,
  };
}

/** Share-text marker per prompt. */
export function rarityEmoji(points: number, valid: boolean): string {
  if (!valid) return "❌";
  if (points >= 90) return "💎";
  if (points >= 70) return "🟣";
  if (points >= 40) return "🔵";
  return "⚪";
}

/** Longest run of consecutive valid answers. */
export function longestValidRun(valid: readonly boolean[]): number {
  let best = 0;
  let run = 0;
  for (const value of valid) {
    run = value ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Spoiler-free share text: no prompts, no countries. */
export function buildShareText(header: string, results: readonly { valid: boolean; points: number }[]): string {
  const total = results.reduce((sum, result) => sum + (result.valid ? result.points : 0), 0);
  const lines = results.map((result, index) => `${index + 1}. ${rarityEmoji(result.points, result.valid)} ${result.valid ? result.points : 0}`);
  return [header, ...lines, `${total}/${results.length * MAX_PROMPT_POINTS}`, "geo-nerds.com"].join("\n");
}
