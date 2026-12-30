"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { LeaveInfo } from "@/components/game/leave-sheet";
import type { ReviewItem } from "@/components/game/review";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";

/** What the seasonal games share: counting a run and handing it over with a share text. */

/** Ten extra points per right answer in a row, at most fifty. */
export const streakBonus = (streakBefore: number) => Math.min(50, streakBefore * 10);

/** The run as a row of little pictures. Long runs are broken into rows of six, so that they fit on every screen. */
const picture = (marks: RunMark[], icon: string) => marks.map((mark, i) => `${i && marks.length > 12 && i % 6 === 0 ? "\n" : ""}${mark.good ? icon : "▫️"}`).join("");

export interface RunMark extends ReviewItem { points: number; /** Counts for the collection. */ cca3?: string }

export function useRunLog(handlers: PlayHandlers, total: number, { name, icon }: { name: string; icon: string }) {
  const [marks, setMarks] = useState<RunMark[]>([]);
  const list = useRef<RunMark[]>([]);
  const startedAt = useRef(Date.now());
  const endedAt = useRef<number | null>(null);
  const finished = useRef(false);
  const practice = handlers.practice;
  const streakOf = (all: RunMark[]) => {
    let streak = 0, best = 0;
    for (const mark of all) { streak = mark.good ? streak + 1 : 0; best = Math.max(best, streak); }
    return { streak, best };
  };
  const pointsOf = (all: RunMark[]) => (practice ? 0 : all.reduce((sum, mark) => sum + mark.points, 0));

  const add = useCallback((mark: RunMark) => {
    list.current = [...list.current, mark];
    if (list.current.length >= total) endedAt.current ??= Date.now();
    setMarks(list.current);
    if (mark.good) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
  }, [total]);
  /** The clock starts when the first question can be seen, not while things still load. */
  const begin = useCallback(() => { startedAt.current = Date.now(); }, []);
  const finish = () => {
    const all = list.current;
    if (finished.current || all.length === 0) return;
    finished.current = true;
    const correct = all.filter((mark) => mark.good).length;
    handlers.onFinish({
      score: pointsOf(all), correct, total: all.length, bestStreak: streakOf(all).best,
      durationMs: Math.max(500, (endedAt.current ?? Date.now()) - startedAt.current), marks: all.map((mark) => mark.good),
      countryHits: [...new Set(all.flatMap((mark) => (mark.good && mark.cca3 ? [mark.cca3] : [])))],
      review: all,
      wrap: practice ? undefined : { share: `GeoNerds ${name} ${icon}\n${picture(all, icon)}\n${correct}/${all.length}\ngeo-nerds.com` },
    });
  };
  const complete = marks.length >= total;
  // A finished run still counts when the player closes the page before looking at the result.
  useCommitOnLeave(finish, { active: complete, hiddenMs: 20_000 });
  const latest = useRef(finish);
  useEffect(() => { latest.current = finish; });
  const leave: LeaveInfo = { done: marks.length, total, practice, challenge: handlers.challenge, onFinish: () => latest.current() };
  return { marks, score: pointsOf(marks), streak: streakOf(marks).streak, correct: marks.filter((mark) => mark.good).length, complete, leave, add, begin, finish };
}
