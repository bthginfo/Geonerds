"use client";

import { useEffect, useState } from "react";
import { dailyStreak, readDailyRecord } from "@/games/puzzle-kit";
import type { Difficulty, GameId } from "@/lib/types";

/** Games with a new board every day, the newest first. */
export const DAILY_PUZZLE_IDS: GameId[] = ["country-golf", "balloon-voyage", "five-pins", "geo-groups", "letter-atlas", "place-trails", "geo-brackets", "rare-finds", "size-up", "flag-scratch"];
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

export type DailyPuzzleState = Partial<Record<GameId, { solved: boolean; streak: number }>>;

/** What this visitor has solved today; empty until the browser has looked it up. */
export function useDailyPuzzles(): { state: DailyPuzzleState; solved: number; next: GameId } {
  const [state, setState] = useState<DailyPuzzleState>({});
  useEffect(() => {
    const read = () => setState(Object.fromEntries(DAILY_PUZZLE_IDS.map((id) => [id, {
      solved: DIFFICULTIES.some((difficulty) => readDailyRecord(id, difficulty)),
      streak: dailyStreak(id),
    }])));
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, []);
  // A running streak is what a visitor would hate to lose.
  const open = DAILY_PUZZLE_IDS.filter((id) => !state[id]?.solved);
  const next = open.reduce<GameId | null>((best, id) => ((state[id]?.streak ?? 0) > (best ? state[best]?.streak ?? 0 : 0) ? id : best), null) ?? open[0] ?? DAILY_PUZZLE_IDS[0];
  return { state, solved: DAILY_PUZZLE_IDS.length - open.length, next };
}
