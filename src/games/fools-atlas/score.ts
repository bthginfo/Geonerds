import type { Difficulty } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { streakBonus } from "@/games/season-kit";

/** Points for a prank found with the first, second and third tap. */
export const STEPS = [100, 60, 30] as const;

/** Wrong taps a page allows; with the last one the solution is shown. */
export const triesFor = (difficulty: Difficulty, pranks: number) => (difficulty === "easy" ? 3 : 2) + (pranks > 1 ? 1 : 0);

/**
 * Points of a page. `caught` holds for every prank found how many wrong taps came before it.
 * A page counts as right only when all its pranks were found; the bonus for a streak goes with that.
 */
export function pointsFor(caught: readonly number[], pranks: number, streakBefore: number, difficulty: Difficulty): number {
  const base = caught.reduce((sum, wrong) => sum + STEPS[Math.min(wrong, STEPS.length - 1)], 0) / pranks;
  return Math.round((base + (caught.length === pranks ? streakBonus(streakBefore) : 0)) * DIFFICULTY_MULTIPLIER[difficulty]);
}
