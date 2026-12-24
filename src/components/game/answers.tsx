"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, CornerDownLeft, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { matchAnswer } from "@/lib/fuzzy";
import { cn } from "@/lib/utils";

/** Runs an action for the number keys 1-9 unless a dialog is open or the player is typing. */
export function useNumberKeys(onNumber: (index: number) => void, active = true) {
  const latest = useRef(onNumber);
  useEffect(() => { latest.current = onNumber; });
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || !/^[1-9]$/.test(event.key)) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      latest.current(Number(event.key) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

export interface AnswerOption {
  id: string;
  label: string;
  /** Shown once the question is answered: the wrong options teach something too. */
  flag?: string;
  /** Show the flag from the start. */
  flagFirst?: boolean;
  /** Small second line. */
  detail?: string;
  /** Value revealed with the answer. */
  note?: string;
}

/** The look of an answer button: open, right, wrong, or one of the rest once the question is settled. */
export function tileClass(state: "open" | "right" | "wrong" | "rest", night = false) {
  return cn(
    "group relative flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left text-[15px] font-semibold leading-tight transition-[background-color,border-color,transform,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-15 lg:px-3.5 lg:text-base",
    night
      ? "border-white/15 bg-slate-950/75 text-white backdrop-blur-md enabled:hover:border-white/40 enabled:hover:bg-slate-900"
      : "border-transparent bg-card text-card-foreground shadow-[0_1px_2px_oklch(0.2_0.02_255/.08),0_5px_14px_-8px_oklch(0.2_0.02_255/.28)] enabled:hover:border-primary/60 dark:border-border dark:shadow-none",
    "enabled:active:scale-[.975] motion-reduce:enabled:active:scale-100",
    state === "right" && "tile-pop border-success bg-success text-white shadow-none dark:border-success dark:text-emerald-950",
    state === "wrong" && "animate-shake border-danger bg-danger text-white shadow-none dark:border-danger dark:text-red-950",
    state === "rest" && (night ? "opacity-60" : "bg-card/60 text-muted-foreground shadow-none"),
  );
}

/** The key that picks an answer, on devices with a keyboard. */
export function KeyHint({ index, plain = false }: { index: number; plain?: boolean }) {
  return <kbd aria-hidden className={cn("hidden h-7 w-7 shrink-0 place-items-center rounded-lg font-sans text-xs font-bold lg:pointer-fine:grid", plain ? "bg-white/20" : "bg-muted text-muted-foreground group-enabled:group-hover:bg-primary group-enabled:group-hover:text-primary-foreground")}>{index + 1}</kbd>;
}

/**
 * The one set of answer buttons for every quiz: two by two on a phone, a list
 * with key numbers next to a large picture. Right and wrong differ in colour,
 * icon and, for the picked one, motion.
 */
export function AnswerTiles({ options, correctId, picked, answered, onPick, disabled = false, night = false, trim = false, className }: {
  options: AnswerOption[];
  correctId: string;
  picked: string | null;
  answered: boolean;
  onPick: (id: string) => void;
  disabled?: boolean;
  /** Over a dark scene. */
  night?: boolean;
  /** On a phone, drop the unrelated options once answered: the explanation needs the room. */
  trim?: boolean;
  className?: string;
}) {
  const { t, locale } = useT();
  const locked = answered || disabled;
  useNumberKeys((index) => { const option = options[index]; if (option) onPick(option.id); }, !locked);
  // Very long names need the whole width.
  const long = options.some((option) => option.label.length > 34);
  return (
    <div role="group" aria-label={locale === "de" ? "Antworten" : "Answers"} className={cn("grid auto-rows-fr gap-2 transition-opacity lg:grid-cols-1", long ? "grid-cols-1" : "grid-cols-2", disabled && !answered && "opacity-55", className)}>
      {options.map((option, index) => {
        const right = answered && option.id === correctId;
        const wrong = answered && option.id === picked && !right;
        const showFlag = option.flag && (option.flagFirst || answered);
        return (
          <button
            key={option.id}
            type="button"
            disabled={locked}
            onClick={() => onPick(option.id)}
            className={cn(tileClass(right ? "right" : wrong ? "wrong" : answered ? "rest" : "open", night), trim && answered && !right && !wrong && "max-lg:hidden")}
          >
            {showFlag
              ? <FlagImage code={option.flag!} className="w-8 shrink-0 rounded-[4px]" />
              : <KeyHint index={index} plain={night || right || wrong} />}
            <span className="min-w-0 flex-1 hyphens-auto break-words">{option.label}{option.detail && <span className="mt-0.5 block text-xs font-medium opacity-75">{option.detail}</span>}</span>
            {answered && option.note && <span className="shrink-0 text-xs font-bold tabular-nums opacity-90">{option.note}</span>}
            {(right || wrong) && (
              // On a phone the sign sits on the corner, so that the name keeps the width.
              <span className={cn("shrink-0 max-lg:absolute max-lg:-right-1.5 max-lg:-top-1.5 max-lg:grid max-lg:h-6 max-lg:w-6 max-lg:place-items-center max-lg:rounded-full max-lg:bg-card max-lg:shadow-md", right ? "max-lg:text-success" : "max-lg:text-danger")}>
                {right ? <Check className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={3} aria-label={t("common.correct")} /> : <X className="h-4 w-4 lg:h-5 lg:w-5" strokeWidth={3} aria-label={t("common.wrong")} />}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Typed answers. A near miss gets one friendly second try before it counts. Give it a key per question. */
export function TypeAnswer({ accepted, result, onAnswer, placeholderKey = "type.placeholder" }: {
  accepted: string[];
  /** Set once the question is answered. */
  result: "good" | "bad" | null;
  onAnswer: (correct: boolean, typed: string) => void;
  placeholderKey?: string;
}) {
  const { t, locale } = useT();
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState(false);
  const retried = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  useEffect(() => {
    // A mobile keyboard must not hide the question before the player sees it.
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, []);
  function submit() {
    if (result || !typed.trim()) return;
    const match = matchAnswer(typed, accepted);
    if (match.status === "near" && !retried.current) { retried.current = true; setHint(true); return; }
    onAnswer(match.status === "correct", typed.trim());
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <div className="flex gap-2">
        <input
          ref={input} value={typed} onChange={(event) => { setTyped(event.target.value); setHint(false); }} disabled={result !== null}
          aria-label={t(placeholderKey)} aria-describedby={hint && !result ? hintId : undefined}
          autoComplete="off" autoCorrect="off" autoCapitalize="words" enterKeyHint="go" spellCheck={false} placeholder={t(placeholderKey)}
          className={cn("h-14 min-w-0 flex-1 rounded-2xl border-2 bg-card px-4 text-lg font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground focus:border-primary", result === "good" ? "border-success" : result === "bad" ? "border-danger" : "border-border")}
        />
        {!result && <Button type="submit" size="lg" className="h-14 rounded-2xl px-4" disabled={!typed.trim()}><CornerDownLeft className="h-5 w-5" aria-hidden />{locale === "de" ? "Prüfen" : "Check"}</Button>}
      </div>
      {hint && !result && <p id={hintId} role="status" className="mt-2 text-center text-sm font-medium text-amber-800 dark:text-warning">{t("refresh.quiz.retry")}</p>}
    </form>
  );
}
