"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { X, Heart, Flame, Clock, Star } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { formatNumber, formatTime, cn, tweenAt } from "@/lib/utils";
import { GameHelpButton, useGameInfo } from "./game-help";
import { LeaveSheet, type LeaveInfo } from "./leave-sheet";
import { getGame } from "@/games/registry";

/**
 * The bar above every game: leave, name, status, help. Status chips come in one
 * fixed order for all games (see the order-* classes below), so the score is
 * always in the same place. The name shows only where it fits, and in the
 * tightest spot a little smaller, so that a long word is never cut.
 */
export function GameTopBar({
  title,
  onExit,
  children,
  leave,
}: {
  title: string;
  onExit?: () => void;
  children?: React.ReactNode;
  /** A run in progress: ask before its points are thrown away. A duel is asked about from the start, for it has one attempt. */
  leave?: LeaveInfo;
}) {
  const { locale } = useT();
  const [asking, setAsking] = useState(false);
  const info = useGameInfo();
  const Icon = info ? getGame(info.gameId)?.icon : undefined;
  const exitLabel = locale === "de" ? "Spiel verlassen" : "Exit game";
  const exitClass = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  return (
    <div className="geo-glass sticky top-0 z-30" role="region" aria-label={title}>
      <div className="mx-auto flex min-h-14 w-full max-w-5xl items-center gap-1 px-1.5 py-1.5 sm:gap-2 sm:px-3">
        {onExit ? (
          <button type="button" onClick={() => { if (leave && (leave.done > 0 || leave.challenge)) setAsking(true); else onExit(); }} aria-label={exitLabel} className={exitClass}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        ) : (
          <Link href="/" aria-label={exitLabel} className={exitClass}><X className="h-5 w-5" aria-hidden /></Link>
        )}
        <div className="@container flex min-w-0 flex-1 basis-0 items-center">
          <div className="hidden min-w-0 items-center gap-2 @min-[6.4rem]:flex">
            {Icon && <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground @min-[10rem]:flex"><Icon className="h-4.5 w-4.5" aria-hidden /></span>}
            <span className="line-clamp-2 font-display text-[15px] font-bold leading-[1.05] @max-[7.1rem]:text-[13.5px] sm:text-lg sm:leading-tight">{title}</span>
          </div>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 sm:gap-1.5">{children}</div>
        <GameHelpButton />
      </div>
      {/* ProgressBar and TimeBar draw themselves here. */}
      <div data-progress-slot className="absolute inset-x-0 bottom-0" />
      {leave && onExit && <LeaveSheet open={asking} onStay={() => setAsking(false)} onLeave={onExit} info={leave} />}
    </div>
  );
}

const CHIP = "flex min-h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold tabular-nums sm:min-h-8 sm:px-3 sm:text-sm";

/** Counts up to the new value and lets the gained points rise from it. */
export function ScorePill({ value }: { value: number }) {
  const { locale } = useT();
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState(value);
  const [gain, setGain] = useState<{ points: number; id: number } | null>(null);
  const last = useRef(value);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value) return;
    if (value > from) setGain((old) => ({ points: value - from, id: (old?.id ?? 0) + 1 }));
    if (reducedMotion) { setShown(value); return; }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const p = tweenAt(now, start, 420);
      setShown(Math.round(from + (value - from) * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, reducedMotion]);
  return (
    <div aria-label={`${locale === "de" ? "Punkte" : "Score"}: ${formatNumber(value, locale)}`} className={cn(CHIP, "relative order-5 bg-primary text-primary-foreground")}>
      <Star className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden />
      <span aria-hidden>{formatNumber(shown, locale)}</span>
      {gain && !reducedMotion && <span key={gain.id} aria-hidden className="rise-away pointer-events-none absolute right-1 top-full mt-1 whitespace-nowrap rounded-full bg-success px-2 py-0.5 text-xs font-bold text-white dark:text-emerald-950">+{formatNumber(gain.points, locale)}</span>}
    </div>
  );
}

export function StreakPill({ value }: { value: number }) {
  const { locale } = useT();
  if (value < 2) return null;
  return (
    <div key={value} aria-label={`${locale === "de" ? "Serie" : "Streak"}: ${value}`} className={cn(CHIP, "tile-pop order-3 bg-orange-500/15 text-orange-700 dark:text-orange-300")}>
      <Flame className="h-3.5 w-3.5 fill-current" aria-hidden />
      {value}
    </div>
  );
}

export function LivesPill({ lives, max }: { lives: number; max: number }) {
  const { locale } = useT();
  return (
    <div aria-label={locale === "de" ? `${lives} von ${max} Leben` : `${lives} of ${max} lives`} className="order-2 flex min-h-7 items-center gap-0.5 px-1">
      {Array.from({ length: max }).map((_, i) => (
        <Heart key={i} aria-hidden className={cn("h-4 w-4 transition-[transform,color] duration-300 sm:h-5 sm:w-5", i < lives ? "fill-danger text-danger" : "scale-75 text-muted-foreground/45")} />
      ))}
    </div>
  );
}

export function TimerPill({ ms, danger }: { ms: number; danger?: boolean }) {
  const { locale } = useT();
  return (
    <div
      aria-label={`${locale === "de" ? "Verbleibende Zeit" : "Time remaining"}: ${formatTime(ms, locale)}`}
      className={cn(CHIP, "order-4 min-w-[4.2rem] justify-center", danger ? "bg-danger text-white dark:text-red-950" : "bg-muted text-foreground")}
    >
      <Clock className="h-3.5 w-3.5" aria-hidden />
      {formatTime(ms, locale)}
    </div>
  );
}

export function RoundPill({ current, total }: { current: number; total: number }) {
  const { locale } = useT();
  return (
    <div aria-label={locale === "de" ? `Runde ${current} von ${total}` : `Round ${current} of ${total}`} className={cn(CHIP, "order-1 bg-muted text-foreground")}>
      <span>{current}<span className="font-semibold text-muted-foreground">/{total}</span></span>
    </div>
  );
}

/** Finds the slot at the lower edge of the game bar. */
function useBarSlot() {
  const [slot, setSlot] = useState<Element | null>(null);
  useEffect(() => { setSlot(document.querySelector("[data-progress-slot]")); }, []);
  return slot;
}

/** Progress through the run, drawn as the lower edge of the game bar wherever it is rendered. */
export function ProgressBar({ value }: { value: number }) {
  const { locale } = useT();
  const slot = useBarSlot();
  const progress = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  if (!slot) return null;
  return createPortal(
    <div role="progressbar" aria-label={locale === "de" ? "Spielfortschritt" : "Game progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-1 w-full overflow-hidden bg-border/70">
      <div className="h-full origin-left bg-primary transition-transform duration-300 ease-out" style={{ transform: `scaleX(${progress})` }} />
    </div>,
    slot,
  );
}

/** Time left for this question, on the same edge. */
export function TimeBar({ left, limit, paused = false }: { left: number; limit: number; paused?: boolean }) {
  const slot = useBarSlot();
  const share = Math.min(1, Math.max(0, left / limit));
  if (!slot) return null;
  return createPortal(
    <div aria-hidden className="h-1.5 w-full overflow-hidden bg-border/70">
      <div className={cn("h-full origin-left transition-transform duration-100 ease-linear", paused ? "bg-muted-foreground/40" : share < 0.35 ? "bg-danger" : "bg-primary")} style={{ transform: `scaleX(${share})` }} />
    </div>,
    slot,
  );
}
