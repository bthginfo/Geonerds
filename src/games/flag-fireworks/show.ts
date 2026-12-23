import type { Country, Difficulty } from "@/lib/types";
import { COUNTRIES } from "@/data/countries";
import { confusableFlags } from "@/games/flags/confusable";
import { flagRatio, pickDistractors, scratchPool } from "@/games/flag-scratch/generator";
import { streakBonus } from "@/games/season-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { seededShuffle } from "@/lib/random";

export const SHOW_ROUNDS = 12;
/** Columns of sparks, and seconds the flag hangs in the sky. */
export const SHOW_RULES: Record<Difficulty, { columns: number; hold: number }> = {
  easy: { columns: 48, hold: 5 }, medium: { columns: 36, hold: 3 }, hard: { columns: 26, hold: 1.8 },
};

export interface Rocket { answer: Country; options: Country[]; ratio: number }

/** Flags in sparks lose fine detail, so real look-alikes never stand in the same question. */
export function buildShow(difficulty: Difficulty, seed: string): Rocket[] {
  const pool = scratchPool(difficulty), rivals = difficulty === "hard" ? COUNTRIES.filter((c) => c.independent) : pool;
  return seededShuffle(pool, `${seed}:flag-fireworks`).slice(0, SHOW_ROUNDS).map((answer) => {
    const twins = new Set(confusableFlags(answer.cca3)), key = `${seed}:flag-fireworks:${answer.cca3}`;
    const options = pickDistractors(answer, rivals.filter((c) => !twins.has(c.cca3)), difficulty, key);
    return { answer, options: seededShuffle([answer, ...options], `${key}:options`), ratio: flagRatio(answer.flag) };
  });
}

/** 100 points, 50 more while the flag still glows, plus the streak bonus, times the difficulty. */
export const showPoints = (good: boolean, glowing: boolean, streak: number, difficulty: Difficulty) =>
  good ? Math.round((100 + (glowing ? 50 : 0) + streakBonus(streak)) * DIFFICULTY_MULTIPLIER[difficulty]) : 0;
