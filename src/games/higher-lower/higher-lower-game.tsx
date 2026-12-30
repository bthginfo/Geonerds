"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowRight, ArrowUp, Banknote, Check, Fence, Flame, Grid2x2, LandPlot, UsersRound, Wallet, X, type LucideIcon } from "lucide-react";
import type { Country, Locale } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { ReviewItem } from "@/components/game/review";
import { countryName } from "@/data/countries";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, LivesPill, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { scoreForAnswer } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn, tweenAt } from "@/lib/utils";
import { comparisonChain, comparisonText, formatMetric, metricName, metricValue, pickFromChain, type Comparison, type Metric } from "./pairs";

const MAX_LIVES = 3;
/** The number runs, the verdict stays, the panels move on. */
const ROLL_MS = 850, HOLD_MS = 1150, SLIDE_MS = 480;

const ICONS: Record<Metric, LucideIcon> = { population: UsersRound, area: LandPlot, density: Grid2x2, gdp: Banknote, gdpPerHead: Wallet, neighbors: Fence };

type Phase = "asking" | "rolling" | "verdict" | "moving";

export function HigherLowerGame({ practice, seed, recent, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const reduced = useReducedMotion() ?? false;
  const only = useGameInfo()?.only;
  const [deal] = useState(() => comparisonChain(seed ?? newRunSeed(), recent));
  // Practising mistakes: these comparisons only, which no longer form a chain.
  const [missed] = useState(() => (only ? pickFromChain(deal, only) : null));
  const roundAt = (at: number): Comparison | undefined => (missed ? missed[at] : at < 0 ? undefined : deal(at));

  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("asking");
  const [higher, setHigher] = useState(false);
  const [log, setLog] = useState<ReviewItem[]>([]);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const phaseNow = useRef<Phase>("asking");
  const started = useRef(Date.now());
  const finished = useRef(false);
  const hits = useRef(new Set<string>());
  const question = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const { schedule, clearTimers } = useGameTimeouts();

  const round = roundAt(index)!;
  const good = log.at(-1)?.good ?? false;
  const over = phase === "verdict" && (lives <= 0 || !roundAt(index + 1));
  // While the panels move, the numbers still belong to the comparison just made.
  const shown = phase === "moving" ? roundAt(index - 1)!.metric : round.metric;
  const from = metricValue(round.a, round.metric), to = metricValue(round.b, round.metric);

  function go(phase: Phase) { phaseNow.current = phase; setPhase(phase); }

  function finish() {
    if (finished.current || !log.length) return;
    finished.current = true;
    clearTimers();
    onFinish({
      score, correct: log.filter((item) => item.good).length, total: log.length, bestStreak: best,
      durationMs: Date.now() - started.current, mode: "endless", countryHits: [...hits.current], marks: log.map((item) => item.good), review: log,
    });
  }

  function guess(up: boolean) {
    if (phaseNow.current !== "asking" || finished.current) return;
    setHigher(up);
    if (reduced) { settle(up); return; }
    go("rolling");
    schedule(() => settle(up), ROLL_MS);
  }

  function settle(up: boolean) {
    const right = up === to > from;
    setLog((all) => [...all, {
      key: round.key, good: right, flag: round.b.flag,
      answer: `${countryName(round.b, locale)} ${formatMetric(to, round.metric, locale)}`,
      subject: `${metricName(round.metric, locale)}, ${countryName(round.a, locale)} ${formatMetric(from, round.metric, locale)}`,
      picked: right ? undefined : t(up ? "hl.higher" : "hl.lower"),
    }]);
    if (right) {
      sound.correct(); haptic.success();
      hits.current.add(round.b.cca3);
      if (!practice) setScore((value) => value + scoreForAnswer({ correct: true, difficulty: "medium" }));
      setStreak(streak + 1);
      setBest((value) => Math.max(value, streak + 1));
    } else {
      sound.wrong(); haptic.error();
      setStreak(0);
      if (!practice) setLives((value) => value - 1);
    }
    go("verdict");
  }

  function next() {
    if (phaseNow.current !== "verdict" || finished.current) return;
    clearTimers();
    if (over) { finish(); return; }
    setIndex(index + 1);
    go("moving");
    schedule(() => go("asking"), reduced ? 30 : SLIDE_MS);
  }

  const latest = useRef({ guess, next, finish });
  useEffect(() => { latest.current = { guess, next, finish }; });

  // A right answer rolls on by itself; a wrong one waits until it has been read.
  const rolling = phase === "verdict" && good && !over && !reduced;
  useEffect(() => { if (rolling) schedule(() => latest.current.next(), HOLD_MS); }, [rolling, schedule]);

  useEffect(() => {
    if (document.querySelector('[role="dialog"]')) return;
    if (phase === "asking") question.current?.focus({ preventScroll: true });
    else if (phase === "verdict") nextButton.current?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || document.querySelector('[role="dialog"]')) return;
      if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); latest.current.guess(event.key === "ArrowUp"); return; }
      if ((event.key === "Enter" || event.key === " ") && (event.target as HTMLElement | null)?.closest("button, a")) return;
      if (event.key === "Enter" || event.key === " " || event.key === "ArrowRight") { event.preventDefault(); latest.current.next(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The run is over, but the player may close the page before looking at the result.
  useCommitOnLeave(finish, { active: over && !practice, hiddenMs: 20_000 });

  // Panels keep their place in one long row, which moves on under the frame.
  const panels: { at: number; country: Country }[] = [];
  let position = 0, current = 0;
  for (let at = Math.max(0, index - 1); at <= index + 1; at++) {
    const entry = roundAt(at);
    if (!entry) break;
    if (missed || !panels.length) panels.push({ at: position++, country: entry.a });
    if (at === index) current = position - 1;
    panels.push({ at: position++, country: entry.b });
  }
  const base = missed ? index * 2 : index;

  const Icon = ICONS[shown];
  const verdict = phase === "verdict";
  const newCategory = phase === "asking" && index > 0 && roundAt(index - 1)?.metric !== round.metric;
  const line = comparisonText(from, to, round.metric, locale);

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.higher-lower.name")} onExit={onExit} leave={{ done: log.length, total: missed?.length ?? log.length, practice, onFinish: finish }}>
        {missed && <RoundPill current={Math.min(index + 1, missed.length)} total={missed.length} />}
        {!practice && <LivesPill lives={lives} max={MAX_LIVES} />}
        <StreakPill value={streak} />
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      {missed && <ProgressBar value={log.length / missed.length} />}

      <div
        className="relative isolate min-h-[max(31rem,calc(100dvh-3.6rem))] flex-1 select-none overflow-hidden bg-slate-950 text-white landscape:min-h-[max(17rem,calc(100dvh-3.6rem))]"
        // Anywhere is fine to hurry the chain along.
        onClick={() => { if (verdict && good) next(); }}
      >
        <h2 ref={question} tabIndex={-1} className="sr-only">
          {metricName(round.metric, locale)}. {countryName(round.a, locale)}: {formatMetric(from, round.metric, locale)}. {countryName(round.b, locale)}: {de ? "höher oder tiefer?" : "higher or lower?"}
        </h2>

        {panels.map((panel) => {
          const slot = panel.at - current;
          if (slot < -2 || slot > 3) return null;
          const isKnown = slot === 0, isNew = slot === 1;
          const value = metricValue(panel.country, shown);
          const larger = verdict && (isKnown || isNew) && (isNew ? to > from : from > to);
          return (
            <Panel key={`${base + slot}`} country={panel.country} locale={locale} slot={slot}>
              <p className={cn("font-display text-[2.1rem] font-bold leading-none tabular-nums landscape:text-3xl landscape:lg:text-5xl", verdict && isNew && (good ? "text-emerald-300" : "text-red-300"))}>
                {isNew
                  ? phase === "rolling"
                    ? <RollingValue from={from} to={to} metric={round.metric} locale={locale} />
                    : verdict ? formatMetric(to, round.metric, locale) : <span aria-hidden className="opacity-70">?</span>
                  : slot < 1 ? formatMetric(value, shown, locale) : <span aria-hidden className="opacity-70">?</span>}
              </p>
              <p className={cn("h-6 text-[15px] font-semibold leading-6 text-white/90 transition-opacity landscape:lg:h-7 landscape:lg:text-lg landscape:lg:leading-7", larger ? "opacity-100" : "opacity-0")}>{larger ? line : ""}</p>
            </Panel>
          );
        })}

        {/* The category sits where both countries meet and turns into the verdict. */}
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-4 landscape:items-start landscape:pt-[19dvh]">
          <div
            key={verdict ? `verdict-${index}` : shown}
            className={cn(
              "animate-pop flex min-h-12 max-w-full items-center gap-2.5 rounded-full py-2 pl-3 pr-5 font-display text-xl font-bold leading-tight shadow-[0_10px_30px_-8px_rgb(2_6_23/.7)] ring-4 ring-slate-950 landscape:lg:min-h-14 landscape:lg:text-2xl",
              verdict ? (good ? "bg-success text-white dark:text-emerald-950" : "bg-danger text-white dark:text-red-950") : newCategory ? "bg-primary text-primary-foreground" : "bg-white text-slate-950",
            )}
          >
            {verdict
              ? good ? streak > 2 ? <Flame className="h-6 w-6 shrink-0 fill-current" aria-hidden /> : <Check className="h-6 w-6 shrink-0" strokeWidth={3} aria-hidden /> : <X className="h-6 w-6 shrink-0" strokeWidth={3} aria-hidden />
              : <Icon className="h-6 w-6 shrink-0" aria-hidden />}
            <span role="status">{verdict ? (good ? (streak > 2 ? (de ? `${streak} in Folge!` : `${streak} in a row!`) : t("common.correct")) : t("common.wrong")) : metricName(shown, locale)}</span>
            {verdict && <span className="sr-only">{countryName(round.b, locale)}: {formatMetric(to, round.metric, locale)}</span>}
          </div>
        </div>

        <div className="absolute bottom-0 right-0 z-20 flex w-full justify-center px-3 pb-[max(14px,env(safe-area-inset-bottom))] landscape:w-1/2 landscape:lg:pb-10">
          {verdict && (!good || over || reduced) ? (
            <button ref={nextButton} type="button" onClick={(event) => { event.stopPropagation(); next(); }} className="dock-in flex h-15 w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-slate-950 shadow-lg transition-transform hover:bg-white/90 active:scale-[.98] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white motion-reduce:active:scale-100">
              {over ? (de ? "Zum Ergebnis" : "See result") : t("common.next")}<ArrowRight className="h-5 w-5" aria-hidden />
            </button>
          ) : (
            <div className={cn("grid w-full max-w-md grid-cols-2 gap-2.5 transition-opacity duration-200", (verdict || phase === "moving") && "pointer-events-none opacity-0")}>
              {([true, false] as const).map((up) => {
                const Arrow = up ? ArrowUp : ArrowDown;
                return (
                  <button
                    key={String(up)} type="button" disabled={phase !== "asking"} onClick={(event) => { event.stopPropagation(); guess(up); }}
                    className={cn("group flex h-15 min-w-0 items-center justify-center gap-2 rounded-2xl bg-white text-lg font-bold text-slate-950 shadow-lg transition-[transform,opacity] enabled:hover:bg-white/90 enabled:active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white motion-reduce:enabled:active:scale-100", phase === "rolling" && higher !== up && "opacity-35")}
                  >
                    <Arrow className="h-6 w-6 shrink-0 transition-transform group-enabled:group-hover:scale-110" strokeWidth={2.8} aria-hidden />{t(up ? "hl.higher" : "hl.lower")}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** One country, filled by its flag. The slot says where it stands: known, asked, or waiting outside the frame. */
function Panel({ country, locale, slot, children }: { country: Country; locale: Locale; slot: number; children: React.ReactNode }) {
  return (
    <section
      aria-hidden={slot !== 0 && slot !== 1}
      className="absolute left-0 top-0 h-1/2 w-full overflow-hidden border-b-[3px] border-slate-950 transition-[translate] ease-[cubic-bezier(.65,0,.25,1)] will-change-[translate] landscape:h-full landscape:w-1/2 landscape:border-b-0 landscape:border-r-[3px] [translate:0_calc(var(--slot)*100%)] landscape:[translate:calc(var(--slot)*100%)_0]"
      style={{ "--slot": slot, transitionDuration: `${SLIDE_MS}ms` } as React.CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/flags-true/${country.flag}.svg`} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(2_6_23/.86),rgb(2_6_23/.62)_48%,rgb(2_6_23/.1)_90%)]" />
      <div className={cn(
        "absolute inset-x-0 bottom-0 flex flex-col items-center gap-1.5 px-5 text-center transition-[padding] ease-[cubic-bezier(.65,0,.25,1)] [text-shadow:0_2px_14px_rgb(2_6_23/.8)] landscape:pb-24 landscape:lg:gap-3 landscape:lg:pb-36",
        slot < 1 ? "pb-6" : "pb-[calc(max(14px,env(safe-area-inset-bottom))+4.3rem)]",
      )} style={{ transitionDuration: `${SLIDE_MS}ms` }}>
        <h3 className="text-balance font-display text-[2.4rem] font-bold leading-none landscape:text-3xl landscape:lg:text-6xl">{countryName(country, locale)}</h3>
        {children}
      </div>
    </section>
  );
}

/** Runs from the known value up or down to the other one: the direction itself is the answer. */
function RollingValue({ from, to, metric, locale }: { from: number; to: number; metric: Metric; locale: string }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const p = tweenAt(now, start, ROLL_MS), eased = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      setValue(metric === "neighbors" ? Math.round(from + (to - from) * eased) : from * (to / from) ** eased);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [from, to, metric]);
  return <>{formatMetric(value, metric, locale)}</>;
}
