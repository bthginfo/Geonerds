import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { streakBonus } from "@/games/season-kit";
import type { Difficulty } from "@/lib/types";

/**
 * A guess is worth 100 points minus one for every few minutes it is off, and 50
 * more within five minutes. Up to `TOLERANCE` it counts as right and continues
 * the streak. Most for a right answer: (100 + 50 + 50) times the multiplier;
 * most for a wrong one: 79 times the multiplier, on easy just outside the hour.
 */
export const TOLERANCE: Record<Difficulty, number> = { easy: 60, medium: 45, hard: 30 };
const MINUTES_PER_POINT: Record<Difficulty, number> = { easy: 3, medium: 2, hard: 1 };
export const EXACT = 5;
const CLOSE = 15;

export type Grade = "exact" | "close" | "good" | "off";

/** Whole minutes between guess and truth; a player never sees the seconds. */
export const difference = (guess: number, truth: number) => Math.abs(Math.round(guess) - Math.round(truth));

export function gradeOf(difficulty: Difficulty, off: number): Grade {
  return off <= EXACT ? "exact" : off <= CLOSE ? "close" : off <= TOLERANCE[difficulty] ? "good" : "off";
}

export function guessPoints(difficulty: Difficulty, off: number, streakBefore: number): number {
  const right = off <= TOLERANCE[difficulty], near = Math.max(0, 100 - Math.ceil(off / MINUTES_PER_POINT[difficulty]));
  return Math.round(DIFFICULTY_MULTIPLIER[difficulty] * (near + (off <= EXACT ? 50 : 0) + (right ? streakBonus(streakBefore) : 0)));
}

/** For the rounds with buttons. */
export const pickPoints = (difficulty: Difficulty, right: boolean, streakBefore: number) => (right ? Math.round(DIFFICULTY_MULTIPLIER[difficulty] * (100 + streakBonus(streakBefore))) : 0);
