"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CalendarCheck, Infinity as InfinityIcon, RotateCcw } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import type { Difficulty, GameId } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { dailyStreak, isDailyVariant, msUntilNextDaily, readDailyRecord } from "./puzzle-kit";

const COPY = {
  en: {
    title: "Today’s puzzle is done",
    points: (n: string) => `${n} points`,
    streak: (n: number) => `Daily streak: ${n}`,
    result: "Your result today",
    next: "Next daily puzzle in",
    endless: "Play an endless round",
    replay: "Replay today’s puzzle",
    note: "Endless deals a fresh puzzle every time. A replay keeps your first daily result.",
  },
  de: {
    title: "Tagesrätsel schon erledigt",
    points: (n: string) => `${n} Punkte`,
    streak: (n: number) => `Tagesserie: ${n}`,
    result: "Dein Ergebnis von heute",
    next: "Nächstes Tagesrätsel in",
    endless: "Endlos-Runde spielen",
    replay: "Tagesrätsel noch einmal spielen",
    note: "Endlos gibt dir jedes Mal ein neues Rätsel. Beim Wiederholen bleibt dein erstes Tagesergebnis stehen.",
  },
} as const;

/**
 * Starting a daily puzzle that was already finished today used to deal the
 * same solved board again without asking. This shows the day's result and
 * offers a fresh endless round (or a deliberate replay) instead.
 */
export function DailyGate({ gameId, difficulty, handlers, children }: {
  gameId: GameId;
  /** Difficulty the game files its daily record under. */
  difficulty?: Difficulty;
  handlers: PlayHandlers;
  children: (handlers: PlayHandlers) => ReactNode;
}) {
  const { t, locale } = useT();
  const recordDifficulty = difficulty ?? handlers.difficulty;
  const daily = isDailyVariant(handlers.variant) && !handlers.challenge && !handlers.practice;
  const [record] = useState(() => (daily ? readDailyRecord(gameId, recordDifficulty) : null));
  const [streak] = useState(() => (record ? dailyStreak(gameId) : 0));
  const [choice, setChoice] = useState<"endless" | "replay" | null>(null);
  const waiting = Boolean(record) && choice === null;
  const [left, setLeft] = useState(() => msUntilNextDaily());

  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => setLeft(msUntilNextDaily()), 30_000);
    return () => window.clearInterval(id);
  }, [waiting]);

  if (!waiting || !record) return children(choice === "endless" ? { ...handlers, variant: "endless" } : handlers);

  const copy = COPY[locale];
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t(`games.${gameId}.name`)} onExit={handlers.onExit} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10 pt-6">
        <section aria-labelledby="daily-gate-title" className="rounded-3xl border border-success/40 bg-success/10 p-5 text-center shadow-sm">
          <CalendarCheck className="mx-auto h-8 w-8 text-success" aria-hidden />
          <h1 id="daily-gate-title" className="mt-2 text-xl font-extrabold tracking-tight">{copy.title}</h1>
          <p className="mt-1 text-sm font-semibold tabular-nums text-muted-foreground">
            {copy.points(formatNumber(record.score, locale))}{streak > 0 && <> · {copy.streak(streak)}</>}
          </p>
          <pre aria-label={copy.result} className="mx-auto mt-4 w-fit max-w-full whitespace-pre-wrap break-words rounded-2xl bg-card px-4 py-3 text-left font-mono text-sm leading-snug">{record.share}</pre>
          <p className="mt-3 text-xs font-medium tabular-nums text-muted-foreground">{copy.next} {hours > 0 && `${hours} h `}{minutes} min</p>
        </section>
        <div className="mt-4 grid gap-2">
          <Button size="lg" className="w-full gap-2" onClick={() => setChoice("endless")}><InfinityIcon className="h-5 w-5" aria-hidden />{copy.endless}</Button>
          <Button size="lg" variant="outline" className="w-full gap-2" onClick={() => setChoice("replay")}><RotateCcw className="h-4 w-4" aria-hidden />{copy.replay}</Button>
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">{copy.note}</p>
      </main>
    </div>
  );
}
