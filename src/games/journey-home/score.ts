import { streakBonus } from "@/games/season-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";

/** What everyone at home in time is worth at most on top, for each passenger of the journey. */
export const BONUS = 50;
/** 100 points, at most 50 for a streak and at most 50 from the journey, before the level counts. */
export const MAX_PER_PASSENGER = 200;

/** A passenger who is home by eight. Whoever comes later brings nothing. */
export const passengerPoints = (difficulty: Difficulty, streakBefore: number): number =>
  Math.round((100 + streakBonus(streakBefore)) * DIFFICULTY_MULTIPLIER[difficulty]);

/**
 * For a journey with everybody home in time: all of it for the best possible
 * time, nothing for the very last minute, evenly in between.
 */
export function journeyBonus(difficulty: Difficulty, passengers: number, { used, best, budget }: { used: number; best: number; budget: number }): number {
  if (used > budget) return 0;
  const early = budget > best ? (budget - Math.max(best, used)) / (budget - best) : 1;
  return Math.floor(BONUS * passengers * early * DIFFICULTY_MULTIPLIER[difficulty]);
}
