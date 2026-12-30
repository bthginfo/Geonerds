import { streakBonus } from "@/games/season-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";

/** Only a right answer counts: 100 and up to 50 for the ones before it, times the level. */
export const pointsFor = (difficulty: Difficulty, streakBefore: number) => Math.round((100 + streakBonus(streakBefore)) * DIFFICULTY_MULTIPLIER[difficulty]);
