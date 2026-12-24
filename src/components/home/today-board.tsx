"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Flame } from "lucide-react";
import { getGame, type GameConfig } from "@/games/registry";
import { msUntilNextDaily } from "@/games/puzzle-kit";
import { DAILY_PUZZLE_IDS, type DailyPuzzleState } from "@/hooks/use-daily-puzzles";
import { useT } from "@/i18n/I18nProvider";
import { dateKey, streakFromDates, weekKey } from "@/lib/daily";
import { cn } from "@/lib/utils";
import { useDaily } from "@/store/daily";
import { useWeekly } from "@/store/weekly";
import type { GameId } from "@/lib/types";
import { CoverArt } from "./game-art";
import { GameFeature, GameRow } from "./game-tile";

/** The mixed quiz of the day or the week, as a list entry like the puzzles. */
export function SeriesRow({ kind, className }: { kind: "daily" | "weekly"; className?: string }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const pathname = usePathname();
  const daily = useDaily((state) => state.results), weekly = useWeekly((state) => state.results);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const done = mounted && Boolean(kind === "daily" ? daily[dateKey()] : weekly[weekKey()]);
  const streak = mounted && kind === "daily" ? streakFromDates(Object.keys(daily)) : 0;
  return (
    <Link href={`/${kind}`} aria-current={pathname === `/${kind}` ? "page" : undefined} className={cn("group flex min-h-16 min-w-0 items-center gap-3 rounded-2xl py-1.5 pr-2 transition-colors hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary", className)}>
      <CoverArt id={kind} gradient={kind === "daily" ? "from-orange-400 to-rose-500" : "from-violet-500 to-fuchsia-600"} sizes="96px" className="h-13 w-21 shrink-0 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-base font-bold leading-tight group-hover:text-primary">{t(`${kind}.title`)}</span>
        <span className="mt-0.5 flex items-center gap-2.5 text-xs font-medium text-muted-foreground">
          <span className={cn("truncate", done && "font-semibold text-success")}>{done ? (kind === "daily" ? (de ? "Heute gespielt" : "Played today") : (de ? "Diese Woche gespielt" : "Played this week")) : kind === "daily" ? (de ? "8 gemischte Fragen" : "8 mixed questions") : (de ? "20 schwere Fragen" : "20 hard questions")}</span>
          {streak > 0 && <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold tabular-nums text-orange-700 dark:text-orange-300"><Flame className="h-3.5 w-3.5" aria-hidden />{streak}</span>}
        </span>
      </span>
      {done && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success text-white dark:text-background"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /></span>}
    </Link>
  );
}

/** "in 5 h": puzzles change at midnight UTC, whatever the visitor's own clock says. */
export function useNextPuzzles(): string | null {
  const { locale } = useT();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(msUntilNextDaily());
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  if (left === null) return null;
  const minutes = Math.max(1, Math.round(left / 60_000));
  if (minutes < 60) return locale === "de" ? `Neue in ${minutes} Min.` : `New in ${minutes} min`;
  return locale === "de" ? `Neue in ${Math.round(minutes / 60)} Std.` : `New in ${Math.round(minutes / 60)} h`;
}

/** Everything with a new board today: the next open puzzle large, the others as a list. */
export function TodayBoard({ state, next, series = ["daily", "weekly"] }: { state: DailyPuzzleState; next: GameId; series?: ("daily" | "weekly")[] }) {
  const { locale } = useT();
  const de = locale === "de";
  const lead = getGame(next);
  const others = DAILY_PUZZLE_IDS.filter((id) => id !== next).map((id) => getGame(id)).filter((game): game is GameConfig => Boolean(game));
  const solved = state[next]?.solved;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-6">
      {lead && <GameFeature game={lead} meta={{ streak: state[next]?.streak }} sizes="(min-width: 1024px) 460px, 94vw" cta={solved ? (de ? "Noch einmal ansehen" : "See it again") : (de ? "Jetzt lösen" : "Solve it now")} className="min-h-60 lg:min-h-full" />}
      <ul className="geo-shelf -mx-4 grid snap-x snap-mandatory auto-cols-[84%] grid-flow-col grid-rows-4 gap-x-4 overflow-x-auto px-4 sm:mx-0 sm:snap-none sm:auto-cols-fr sm:grid-flow-row sm:grid-cols-2 sm:grid-rows-none sm:gap-x-5 sm:overflow-visible sm:px-0">
        {others.map((game) => <li key={game.id} className="min-w-0 snap-start"><GameRow game={game} meta={{ solvedToday: state[game.id]?.solved, streak: state[game.id]?.streak }} /></li>)}
        {series.map((kind) => <li key={kind} className="min-w-0 snap-start"><SeriesRow kind={kind} /></li>)}
      </ul>
    </div>
  );
}
