"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { LeaveInfo } from "@/components/game/leave-sheet";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import type { Locale } from "@/lib/types";
import { pointsFor } from "./play";
import { TEXTS } from "./texts";

/** A map with all its lamps lit. */
export interface Lit {
  key: string;
  region: string;
  taps: number;
  par: number;
  hints: number;
  /** Countries that were tapped, for the collection. */
  countries: string[];
}

const shortest = (map: Lit) => map.hints === 0 && map.taps <= map.par;

/** Counts a run. Solved with a hint counts as "not yet": it comes back sooner and can be practised. */
export function useLampRun(handlers: PlayHandlers, total: number, locale: Locale, name: string) {
  const { difficulty, practice } = handlers;
  const [maps, setMaps] = useState<Lit[]>([]);
  const list = useRef<Lit[]>([]);
  const startedAt = useRef(0), endedAt = useRef(0), finished = useRef(false);
  const pointsOf = (map: Lit) => (practice ? 0 : pointsFor(map.taps, map.par, map.hints, difficulty));

  const begin = useCallback(() => { startedAt.current = Date.now(); }, []);
  const add = useCallback((map: Lit) => {
    if (list.current.length >= total) return;
    list.current = [...list.current, map];
    if (list.current.length === total) endedAt.current = Date.now();
    setMaps(list.current);
  }, [total]);

  const finish = () => {
    const all = list.current, x = TEXTS[locale];
    if (finished.current || !all.length) return;
    finished.current = true;
    const good = all.map((map) => map.hints === 0), best = all.filter(shortest).length;
    let streak = 0, bestStreak = 0;
    for (const right of good) { streak = right ? streak + 1 : 0; bestStreak = Math.max(bestStreak, streak); }
    handlers.onFinish({
      score: all.reduce((sum, map) => sum + pointsOf(map), 0), correct: good.filter(Boolean).length, total: all.length, bestStreak,
      durationMs: Math.max(500, (endedAt.current || Date.now()) - startedAt.current), marks: good,
      countryHits: [...new Set(all.flatMap((map) => (map.hints ? [] : map.countries)))],
      review: all.map((map, index) => ({ key: map.key, good: good[index], helped: map.hints > 0, answer: map.region, subject: x.row(map.taps, map.par, map.hints > 0) })),
      wrap: {
        title: best === all.length ? x.perfect : good.every(Boolean) ? x.allLit : undefined,
        detail: x.detail(best, all.length),
        share: practice ? undefined : `GeoNerds ${name} 🪔\n${all.map((map) => (map.hints ? "▫️" : shortest(map) ? "🪔" : "🔸")).join("")}\n${x.share(best, all.length)}\ngeo-nerds.com`,
      },
    });
  };
  const complete = maps.length >= total;
  // A finished run still counts when the player closes the page before looking at the result.
  useCommitOnLeave(finish, { active: complete, hiddenMs: 20_000 });
  const latest = useRef(finish);
  useEffect(() => { latest.current = finish; });
  const leave: LeaveInfo = { done: maps.length, total, practice, challenge: handlers.challenge, onFinish: () => latest.current() };
  return { score: maps.reduce((sum, map) => sum + pointsOf(map), 0), last: maps.length ? pointsOf(maps[maps.length - 1]) : 0, complete, leave, begin, add, finish };
}
