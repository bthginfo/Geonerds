import { seededShuffle } from "@/lib/random";
import { streakBonus } from "@/games/season-kit";
import { CUSTOMS, type Custom } from "./customs";

export interface DoorRound { custom: Custom; options: string[] }

/** Which custom waits behind which door. */
export function buildDoors(seed: string, count: number): DoorRound[] {
  return seededShuffle(CUSTOMS, `${seed}:advent-doors`).slice(0, count).map((custom) => ({
    custom, options: seededShuffle([custom.cca3, ...custom.others], `${seed}:advent-doors:${custom.cca3}`),
  }));
}

/** 100 points, 50 after the second clue, plus the streak bonus. */
export const doorPoints = (good: boolean, hinted: boolean, streak: number) => (good ? (hinted ? 50 : 100) + streakBonus(streak) : 0);
