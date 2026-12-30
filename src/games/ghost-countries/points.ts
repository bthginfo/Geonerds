import type { Difficulty } from "@/lib/types";
import { streakBonus } from "@/games/season-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Ghost } from "./ghosts";

export const HOME_POINTS = 100;
/** For every country of a broken one, kept even when the lantern goes out. */
export const PIECE_POINTS = 20;

/** Wrong taps until the lantern is empty. The big ghost at the end gets more oil. */
export const oilFor = (ghost: Pick<Ghost, "boss">) => (ghost.boss ? 5 : 3);
export const tapCost = (ghost: Pick<Ghost, "boss">) => (ghost.boss ? 20 : 30);

export interface Outcome {
  ghost: Pick<Ghost, "boss" | "today">;
  /** Countries found. */
  found: number;
  /** Wrong taps. */
  wrong: number;
  home: boolean;
  streakBefore: number;
  difficulty: Difficulty;
}

export function pointsFor({ ghost, found, wrong, home, streakBefore, difficulty }: Outcome): number {
  const pieces = ghost.today.length > 1 ? Math.min(found, ghost.today.length) * PIECE_POINTS : 0;
  const reward = home ? Math.max(0, HOME_POINTS - wrong * tapCost(ghost)) + streakBonus(streakBefore) : 0;
  return Math.round((pieces + reward) * DIFFICULTY_MULTIPLIER[difficulty]);
}

/** The most a ghost with this many countries can bring, at home and when it stays lost. */
export function maxPoints(countries: number, difficulty: Difficulty): { home: number; lost: number } {
  const pieces = (n: number) => (countries > 1 ? n * PIECE_POINTS : 0), times = DIFFICULTY_MULTIPLIER[difficulty];
  return { home: (HOME_POINTS + 50 + pieces(countries)) * times, lost: pieces(countries - 1) * times };
}
