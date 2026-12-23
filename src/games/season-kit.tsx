"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { FlagImage } from "@/components/flag-image";
import { PuzzleWrapUp } from "@/games/puzzle-wrapup";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";

/** What the four seasonal games share: counting a run, answer buttons and the last screen. */

/** Ten extra points per right answer in a row, at most fifty. */
export const streakBonus = (streakBefore: number) => Math.min(50, streakBefore * 10);

export interface RunMark { good: boolean; points: number; cca3?: string }

export function useRunLog(handlers: PlayHandlers, total: number) {
  const [marks, setMarks] = useState<RunMark[]>([]);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const finished = useRef(false);
  let streak = 0, best = 0;
  for (const mark of marks) { streak = mark.good ? streak + 1 : 0; best = Math.max(best, streak); }
  const score = handlers.practice ? 0 : marks.reduce((sum, mark) => sum + mark.points, 0);

  const add = useCallback((mark: RunMark) => {
    setMarks((all) => [...all, mark]);
    if (mark.good) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
  }, []);
  const end = useCallback(() => { setEndedAt((at) => at ?? Date.now()); sound.finish(); window.scrollTo({ top: 0 }); }, []);
  /** The clock starts when the first question can be seen, not while things still load. */
  const begin = useCallback(() => setStartedAt(Date.now()), []);
  const finish = () => {
    if (finished.current || endedAt === null) return;
    finished.current = true;
    handlers.onFinish({
      score, correct: marks.filter((mark) => mark.good).length, total, bestStreak: best,
      durationMs: Math.max(500, endedAt - startedAt), marks: marks.map((mark) => mark.good),
      countryHits: [...new Set(marks.flatMap((mark) => (mark.good && mark.cca3 ? [mark.cca3] : [])))],
    });
  };
  useCommitOnLeave(finish, { active: endedAt !== null, hiddenMs: 20_000 });
  return { marks, score, streak, best, correct: marks.filter((mark) => mark.good).length, done: endedAt !== null, add, end, begin, finish };
}

export interface AnswerOption { id: string; label: string; detail?: string; flag?: string; note?: string }

/** Two to four big answers; number keys work too. */
export function AnswerGrid({ options, answer, picked, onPick, disabled = false, className, tone = "page" }: {
  options: AnswerOption[]; answer: string; picked: string | null; onPick: (id: string) => void; disabled?: boolean; className?: string; tone?: "page" | "night";
}) {
  const { locale } = useT();
  const latest = useRef({ options, picked, onPick, disabled });
  useEffect(() => { latest.current = { options, picked, onPick, disabled }; });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const now = latest.current, option = now.options[Number(event.key) - 1];
      if (!option || now.picked !== null || now.disabled || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      now.onPick(option.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className={cn("grid gap-2", className)}>
      {options.map((option, index) => {
        const right = picked !== null && option.id === answer, wrong = picked === option.id && !right;
        return (
          <button
            key={option.id} type="button" disabled={disabled || picked !== null} onClick={() => onPick(option.id)}
            className={cn(
              "flex min-h-13 items-center gap-3 rounded-2xl border px-3 py-2 text-left text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              tone === "night" ? "border-white/15 bg-slate-950/75 text-white backdrop-blur-md enabled:hover:bg-slate-800" : "border-border bg-card enabled:hover:border-primary enabled:hover:bg-primary/5",
              right && "border-emerald-500 bg-emerald-600 text-white", wrong && "border-rose-500 bg-rose-600 text-white",
              picked !== null && !right && !wrong && "opacity-60",
            )}
          >
            {option.flag ? <FlagImage code={option.flag} className="w-9 shrink-0 rounded" /> : <kbd aria-hidden className={cn("hidden h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold sm:grid", tone === "night" || right || wrong ? "bg-white/15" : "bg-muted text-muted-foreground")}>{index + 1}</kbd>}
            <span className="min-w-0 flex-1 leading-tight">{option.label}{option.detail && <span className="block text-xs font-medium opacity-80">{option.detail}</span>}</span>
            {picked !== null && option.note && <span className="shrink-0 text-xs font-bold tabular-nums">{option.note}</span>}
            {right && <Check className="h-5 w-5 shrink-0" aria-label={locale === "de" ? "Richtig" : "Correct"} />}
            {wrong && <X className="h-5 w-5 shrink-0" aria-label={locale === "de" ? "Falsch" : "Wrong"} />}
          </button>
        );
      })}
    </div>
  );
}

/** Result, share text and the list of rounds. */
export function SeasonEnd({ log, handlers, name, icon, detail, items, className }: {
  log: ReturnType<typeof useRunLog>; handlers: PlayHandlers; name: string; icon: string; detail: string;
  items: { label: string; note?: string; flag?: string; good: boolean }[]; className?: string;
}) {
  const { locale } = useT();
  const share = log.correct / Math.max(1, items.length), de = locale === "de";
  const title = share >= 0.9 ? (de ? "Meisterhaft!" : "Masterful!") : share >= 0.6 ? (de ? "Stark gespielt!" : "Well played!") : de ? "Geschafft!" : "All done!";
  return (
    <div className={cn("grid gap-3", className)}>
      <PuzzleWrapUp
        className="border-border bg-card"
        solved={share >= 0.6} title={title} detail={detail} daily={false} onContinue={log.finish}
        share={handlers.practice ? undefined : `GeoNerds ${name} ${icon}\n${log.marks.map((mark) => (mark.good ? icon : "▫️")).join("")}\n${log.correct}/${items.length}\ngeo-nerds.com`}
      />
      <ol className="grid gap-x-4 rounded-3xl border border-border bg-card px-4 py-2 sm:grid-cols-2">
        {items.map((item, index) => (
          <li key={index} className="flex min-h-10 items-center gap-2.5 py-1.5 text-sm">
            {item.good ? <Check className="h-4 w-4 shrink-0 text-success" aria-label={de ? "Richtig" : "Correct"} /> : <X className="h-4 w-4 shrink-0 text-danger" aria-label={de ? "Falsch" : "Wrong"} />}
            {item.flag && <FlagImage code={item.flag} className="w-7 shrink-0 rounded-sm" />}
            <span className="min-w-0 flex-1 font-semibold leading-snug">{item.label}</span>
            {item.note && <span className="max-w-[45%] text-right text-xs text-muted-foreground">{item.note}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
