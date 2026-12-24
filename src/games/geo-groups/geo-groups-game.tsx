"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Eye, Lightbulb, Shuffle, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, LivesPill, ProgressBar, ScorePill, StreakPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { GroupMap, preloadGroupMap } from "./group-map";
import {
  MAX_MISTAKES,
  categoryLabelKey,
  evaluateGuess,
  generateBoard,
  geoGroupsScore,
  getCategory,
  guessKey,
  shareRows,
  type GeoGroup,
  type GroupLevel,
} from "./generator";

const GAME_ID = "geo-groups" as const;

/** After this many mistakes the game says what kind of group is still open. */
const HINT_AFTER = 2;

/** One colour per group, the same as in the shared result. */
const LEVEL_SURFACE: Record<GroupLevel, string> = {
  0: "border-amber-400/70 bg-amber-200 text-amber-950 dark:border-amber-300/40 dark:bg-amber-400/20 dark:text-amber-50",
  1: "border-emerald-400/70 bg-emerald-200 text-emerald-950 dark:border-emerald-300/40 dark:bg-emerald-400/20 dark:text-emerald-50",
  2: "border-sky-400/70 bg-sky-200 text-sky-950 dark:border-sky-300/40 dark:bg-sky-400/20 dark:text-sky-50",
  3: "border-violet-400/70 bg-violet-200 text-violet-950 dark:border-violet-300/40 dark:bg-violet-400/25 dark:text-violet-50",
};
const LEVEL_HIT: Record<GroupLevel, string> = {
  0: "fill-amber-600 dark:fill-amber-300",
  1: "fill-emerald-600 dark:fill-emerald-300",
  2: "fill-sky-600 dark:fill-sky-300",
  3: "fill-violet-600 dark:fill-violet-300",
};

interface SolvedEntry {
  level: GroupLevel;
  byPlayer: boolean;
}

interface Feedback {
  tone: "success" | "warning" | "danger" | "muted";
  text: string;
}

/** Names a group across runs; the codes put its countries on the map of the run. */
const groupKey = (group: GeoGroup) => `${group.categoryId.toLowerCase()} ${group.members.join(" ")}`;

interface Summary {
  won: boolean;
  found: number;
  mistakes: number;
  score: number;
  share: string;
  streak: number;
}

function shuffled<T>(values: readonly T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** A finished group: what it was, who belonged to it and where that is. */
function SolvedBar({ group, byPlayer }: { group: GeoGroup; byPlayer: boolean }) {
  const { t, locale } = useT();
  const label = t(categoryLabelKey(group.categoryId));
  const names = group.members.map((code) => {
    const country = getCountryByCca3(code);
    return country ? countryName(country, locale) : code;
  }).sort((a, b) => a.localeCompare(b, locale));
  return (
    <div
      role="group"
      aria-label={`${label}. ${t(`geogroups.level.${group.level}`)}`}
      className={cn("relative h-full w-full overflow-hidden rounded-2xl border-2", LEVEL_SURFACE[group.level], !byPlayer && "border-dashed")}
    >
      <GroupMap codes={group.members} hitClass={LEVEL_HIT[group.level]} className="absolute inset-y-0 right-0 h-full w-[46%] [mask-image:linear-gradient(to_right,transparent,black_38%)]" />
      <div className="relative flex h-full w-[68%] flex-col justify-center px-3.5 py-1 lg:px-5">
        <p className={cn("text-pretty font-display font-bold", label.length > 34 ? "text-[15px] lg:text-xl" : "text-[17px] lg:text-[22px]", "leading-[1.1] lg:leading-[1.1]")}>{label}</p>
        <p className="mt-1 text-[13px] leading-snug lg:text-[15px]" lang={locale}>{new Intl.ListFormat(locale, { type: "conjunction" }).format(names)}</p>
        {!byPlayer && <span className="sr-only">{t("geogroups.revealed")}</span>}
      </div>
    </div>
  );
}

export function GeoGroupsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const { schedule } = useGameTimeouts();
  const { difficulty, practice } = handlers;
  const daily = isDailyVariant(handlers.variant) && !handlers.challenge;

  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant: handlers.variant, difficulty, seed: handlers.seed, challenge: handlers.challenge }));
  // The day the board was dealt: finishing after UTC midnight still counts for that day.
  const [dealtAt] = useState(() => new Date());
  const [puzzleNumber] = useState(() => dailyPuzzleNumber(dealtAt));
  const board = useMemo(() => generateBoard(seed, difficulty), [seed, difficulty]);
  // Practising mistakes: the groups found last time are on the board already.
  const only = useGameInfo()?.only;
  const [given] = useState<GroupLevel[]>(() => {
    const open = only ? board.groups.filter((group) => only.has(groupKey(group))) : board.groups;
    return open.length < 2 ? [] : board.groups.filter((group) => !open.includes(group)).map((group) => group.level);
  });
  const wanted = board.groups.length - given.length;

  const [order, setOrder] = useState<string[]>(() => board.tiles.filter((code) => !board.groups.some((group) => given.includes(group.level) && group.members.includes(code))));
  const [selected, setSelected] = useState<string[]>([]);
  const [solved, setSolved] = useState<SolvedEntry[]>(() => given.map((level) => ({ level, byPlayer: true })));
  const [guesses, setGuesses] = useState<string[][]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [locking, setLocking] = useState<GroupLevel | null>(null);
  const [shaking, setShaking] = useState<{ codes: string[]; nonce: number } | null>(null);
  const [phase, setPhase] = useState<"playing" | "revealing" | "done">("playing");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);

  const startedAt = useRef(0);
  const finished = useRef(false);
  /** Set as soon as the board is won or lost, before the last animation ends. */
  const decided = useRef<Summary | null>(null);
  const reported = useRef(false);
  const hits = useRef<string[]>([]);
  const restoreFocus = useRef(false);
  const tileRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    startedAt.current = Date.now();
    preloadGroupMap();
  }, []);

  // After a group locks in, keep keyboard focus inside the grid.
  useEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    const first = order[0];
    if (first) tileRefs.current.get(first)?.focus({ preventScroll: true });
  }, [order]);

  const multiplier = DIFFICULTY_MULTIPLIER[difficulty];
  const found = solved.filter((entry) => entry.byPlayer).length - given.length;
  const liveScore = practice ? 0 : geoGroupsScore({ solvedByPlayer: found, mistakes, multiplier });
  const busy = locking !== null || phase !== "playing";
  const groupByLevel = useMemo(() => new Map(board.groups.map((group) => [group.level, group])), [board]);
  const activeIndex = Math.min(focusIndex, Math.max(0, order.length - 1));
  const difficultyLabel = t(`difficulty.${difficulty}`);
  const labelOf = (level: GroupLevel) => t(categoryLabelKey(groupByLevel.get(level)!.categoryId));
  /** The easiest group that is still open. */
  const nextGroup = board.groups.find((group) => !solved.some((entry) => entry.level === group.level));
  const hint = mistakes >= HINT_AFTER && phase === "playing" && nextGroup ? t(`geogroups.hint.${getCategory(nextGroup.categoryId)!.family}`) : null;

  /** Fixes the result right away, so leaving during the reveal still counts the run. */
  function decide(final: { found: number; mistakes: number; guesses: string[][] }): Summary {
    if (decided.current) return decided.current;
    const won = final.found === wanted;
    const score = practice ? 0 : geoGroupsScore({ solvedByPlayer: final.found, mistakes: final.mistakes, multiplier });
    const name = t("games.geo-groups.name");
    const header = daily
      ? `GeoNerds ${name} #${puzzleNumber} (${difficultyLabel})`
      : `GeoNerds ${name} · ${t("geogroups.shareEndless")} (${difficultyLabel})`;
    const share = [header, ...shareRows(board, final.guesses), "geo-nerds.com"].join("\n");
    if (daily && !practice) writeDailyRecord(GAME_ID, difficulty, { solved: won, score, share, at: Date.now() }, dealtAt);
    decided.current = { won, found: final.found, mistakes: final.mistakes, score, share, streak: daily && !practice ? dailyStreak(GAME_ID, dealtAt) : 0 };
    return decided.current;
  }

  function finishBoard(final: { found: number; mistakes: number; guesses: string[][] }) {
    if (finished.current) return;
    finished.current = true;
    const result = decide(final);
    setSummary(result);
    setPhase("done");
    if (result.won) haptic.success();
  }

  function revealRemaining(final: { found: number; mistakes: number; guesses: string[][] }, message: string) {
    decide(final);
    setPhase("revealing");
    setSelected([]);
    setFeedback({ tone: "muted", text: message });
    const done = new Set(solved.map((entry) => entry.level));
    const remaining = board.groups.filter((group) => !done.has(group.level));
    remaining.forEach((group, index) => {
      schedule(() => {
        setOrder((current) => current.filter((code) => !group.members.includes(code)));
        setSolved((current) => [...current, { level: group.level, byPlayer: false }]);
        if (index === remaining.length - 1) schedule(() => finishBoard(final), reducedMotion ? 0 : 500);
      }, reducedMotion ? 0 : 350 + index * 650);
    });
    if (!remaining.length) finishBoard(final);
  }

  function toggle(code: string) {
    if (busy) return;
    if (!selected.includes(code) && selected.length >= 4) {
      setFeedback({ tone: "muted", text: t("geogroups.full") });
      return;
    }
    haptic.tap();
    setFeedback(null);
    setSelected((current) => (current.includes(code) ? current.filter((value) => value !== code) : [...current, code]));
  }

  /** Four that belong together: gather them in the first free row, then turn them into a bar. */
  function lockIn(guess: string[], level: GroupLevel, done: { found: number; guesses: string[][]; streak: number; solved: number }) {
    sound.correct();
    haptic.success();
    const group = groupByLevel.get(level)!;
    const state = { found: done.found + 1, guesses: [...done.guesses, guess], streak: done.streak + 1, solved: done.solved + 1 };
    setGuesses(state.guesses);
    setStreak(state.streak);
    setBestStreak((best) => Math.max(best, state.streak));
    setFeedback({ tone: "success", text: t("geogroups.correct", { category: labelOf(level) }) });
    setSelected(guess);
    setOrder((current) => [...guess, ...current.filter((code) => !guess.includes(code))]);
    setLocking(level);
    hits.current.push(...group.members);
    // The last four belong together by elimination, nobody has to tap them.
    const last = state.solved === 3 ? board.groups.find((other) => other.level !== level && !solved.some((entry) => entry.level === other.level)) : undefined;
    if (last) decide({ found: state.found + 1, mistakes, guesses: [...state.guesses, last.members] });
    schedule(() => {
      restoreFocus.current = !last && state.solved < 4;
      setOrder((current) => current.filter((code) => !guess.includes(code)));
      setSolved((current) => [...current, { level, byPlayer: true }]);
      setSelected([]);
      setLocking(null);
      if (last) {
        setPhase("revealing");
        schedule(() => lockIn(last.members, last.level, state), reducedMotion ? 150 : 520);
      } else if (state.solved === 4) schedule(() => finishBoard({ found: state.found, mistakes, guesses: state.guesses }), reducedMotion ? 0 : 420);
    }, reducedMotion ? 150 : 560);
  }

  function submit() {
    if (busy || selected.length !== 4) return;
    const guess = [...selected];
    if (guesses.some((previous) => guessKey(previous) === guessKey(guess))) {
      setFeedback({ tone: "muted", text: t("geogroups.already") });
      return;
    }
    const outcome = evaluateGuess(board, guess);
    if (outcome.kind === "correct") {
      lockIn(guess, outcome.level, { found, guesses, streak, solved: solved.length });
      return;
    }

    const nextGuesses = [...guesses, guess];
    setGuesses(nextGuesses);
    sound.wrong();
    haptic.error();
    setStreak(0);
    setShaking({ codes: guess, nonce: (shaking?.nonce ?? 0) + 1 });
    schedule(() => setShaking(null), 520);
    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    const left = MAX_MISTAKES - nextMistakes;
    if (outcome.kind === "one-away") setFeedback({ tone: "warning", text: t("geogroups.oneAway") });
    else if (practice) setFeedback({ tone: "danger", text: t("geogroups.wrongPractice") });
    else if (left > 0) setFeedback({ tone: "danger", text: left === 1 ? t("geogroups.wrongOne") : t("geogroups.wrong", { n: left }) });
    if (!practice && left <= 0) {
      const final = { found, mistakes: nextMistakes, guesses: nextGuesses };
      setPhase("revealing");
      decide(final);
      schedule(() => revealRemaining(final, t("geogroups.outOfMistakes")), reducedMotion ? 400 : 900);
    }
  }

  function onTileKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    switch (event.key) {
      case "ArrowRight": next = index + 1; break;
      case "ArrowLeft": next = index - 1; break;
      case "ArrowDown": next = index + 4; break;
      case "ArrowUp": next = index - 4; break;
      case "Home": next = 0; break;
      case "End": next = order.length - 1; break;
      case "Enter":
        // With four chosen, Enter checks them; Space still takes one back.
        if (selected.length === 4 && !event.repeat) { event.preventDefault(); submit(); }
        return;
      default: return;
    }
    event.preventDefault();
    next = Math.max(0, Math.min(order.length - 1, next));
    setFocusIndex(next);
    tileRefs.current.get(order[next])?.focus({ preventScroll: true });
  }

  const mistakesText = (count: number) => (count === 0 ? t("geogroups.mistakesNone") : count === 1 ? t("geogroups.mistakeOne") : t("geogroups.mistakesMany", { n: count }));
  const titleOf = (result: Summary) => (practice && !result.won ? t("geogroups.practiceTitle") : result.won ? t(result.mistakes === 0 && !given.length ? "geogroups.perfectTitle" : "geogroups.winTitle") : t("geogroups.lossTitle"));
  const detailOf = (result: Summary) => `${t("geogroups.detail", { found: result.found, total: wanted, mistakes: mistakesText(result.mistakes) })}${result.streak > 1 ? ` ${t("geogroups.streak", { n: result.streak })}` : ""}`;

  function handOver() {
    const result = decided.current;
    if (!result || reported.current) return;
    reported.current = true;
    handlers.onFinish({
      score: result.score,
      correct: result.found,
      total: wanted,
      bestStreak: Math.min(bestStreak, result.found),
      durationMs: Math.max(500, Date.now() - (startedAt.current || Date.now())),
      countryHits: [...hits.current],
      review: board.groups.filter((group) => !given.includes(group.level)).map((group) => ({
        key: groupKey(group),
        good: hits.current.includes(group.members[0]),
        answer: labelOf(group.level),
        subject: new Intl.ListFormat(locale, { type: "conjunction" }).format(group.members.map((code) => countryName(getCountryByCca3(code)!, locale))),
      })),
      wrap: { title: titleOf(result), detail: detailOf(result), share: practice ? undefined : result.share, daily: daily && !practice },
    });
  }
  useCommitOnLeave(handOver, { hiddenMs: 20_000 });

  const layoutTransition = { duration: reducedMotion ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t("games.geo-groups.name")}
        onExit={() => { if (decided.current) handOver(); else handlers.onExit(); }}
        leave={phase === "playing" ? { done: found + mistakes, total: wanted, practice, challenge: handlers.challenge } : undefined}
      >
        {!practice && <LivesPill lives={Math.max(0, MAX_MISTAKES - mistakes)} max={MAX_MISTAKES} />}
        <StreakPill value={streak} />
        {!practice && <ScorePill value={liveScore} />}
      </GameTopBar>
      <ProgressBar value={found / wanted} />

      <div className="play-stage max-lg:pb-0! lg:content-center lg:gap-y-5!">
        <header className={cn("pb-2.5 pt-1 text-center lg:col-start-2 lg:row-start-1 lg:self-end lg:p-0 lg:text-left", phase === "done" && "max-lg:hidden")}>
          <p className="text-sm font-medium text-muted-foreground max-lg:hidden">{daily ? t("geogroups.kickerDaily", { n: puzzleNumber }) : t("geogroups.kickerEndless")}, {difficultyLabel}</p>
          <h2 className="text-balance font-display text-[22px] font-bold leading-tight sm:text-2xl lg:mt-1 lg:text-[34px] lg:leading-[1.05]">{t("geogroups.prompt")}</h2>
          {hint
            ? <p className="mt-1 text-balance text-sm leading-snug lg:mt-3 lg:text-base"><Lightbulb className="mb-0.5 mr-1 inline h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden />{hint}</p>
            : <p className="mt-3 text-base leading-snug text-muted-foreground max-lg:hidden">{t("geogroups.promptMore")}</p>}
        </header>

        <div className="play-picture lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[min(74dvh,38rem)]!">
          <div className="grid h-full w-full grid-cols-4 gap-1.5 min-[400px]:gap-2 lg:gap-2.5" style={{ gridTemplateRows: "repeat(4, minmax(0, 1fr))" }} role="group" aria-label={t("geogroups.board")}>
            {solved.map((entry) => (
              <motion.div
                key={`bar-${entry.level}`}
                layout="position"
                initial={reducedMotion || given.includes(entry.level) ? false : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 28 }}
                className="col-span-4 min-h-0"
              >
                <SolvedBar group={groupByLevel.get(entry.level)!} byPlayer={entry.byPlayer} />
              </motion.div>
            ))}
            {order.map((code, index) => {
              const country = getCountryByCca3(code);
              if (!country) return null;
              const name = countryName(country, locale);
              const isSelected = selected.includes(code);
              const isLocking = locking !== null && isSelected;
              const isShaking = Boolean(shaking?.codes.includes(code));
              const longest = Math.max(...name.split(/[\s-]/).map((word) => word.length));
              return (
                <motion.button
                  key={code}
                  layout="position"
                  type="button"
                  ref={(element) => {
                    if (element) tileRefs.current.set(code, element);
                    else tileRefs.current.delete(code);
                  }}
                  tabIndex={index === activeIndex ? 0 : -1}
                  aria-pressed={isSelected}
                  aria-disabled={busy || undefined}
                  onClick={() => toggle(code)}
                  onKeyDown={(event) => onTileKey(event, index)}
                  onFocus={() => setFocusIndex(index)}
                  animate={{
                    x: isShaking && !reducedMotion ? (shaking!.nonce % 2 ? [0, -7, 7, -5, 5, 0] : [0, 7, -7, 5, -5, 0]) : 0,
                    scale: isLocking && !reducedMotion ? [1, 1.06, 1] : 1,
                  }}
                  transition={{ layout: layoutTransition, x: { duration: 0.42 }, scale: { duration: 0.32 } }}
                  className={cn(
                    "relative flex min-h-0 min-w-0 select-none flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border-2 px-1 text-center font-semibold transition-[background-color,border-color,color] duration-150 lg:gap-2.5",
                    "focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    isLocking
                      ? LEVEL_SURFACE[locking]
                      : isShaking
                        ? "border-danger bg-danger/12"
                        : isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-transparent bg-card text-card-foreground shadow-[0_1px_2px_oklch(0.2_0.02_255/.08),0_5px_14px_-8px_oklch(0.2_0.02_255/.28)] hover:border-primary/60 dark:border-border dark:shadow-none",
                    busy && !isLocking && "cursor-default hover:border-transparent",
                  )}
                >
                  <span className="relative flex h-[min(2.4rem,8.4cqh)] max-w-[78%] items-center justify-center lg:h-[min(3.4rem,9.4cqh)]">
                    <FlagImage code={country.flag} rounded={false} className="max-h-full max-w-full rounded-[4px] shadow-[0_2px_5px_-2px_rgb(0_0_0/.4)]" style={{ height: "100%" }} />
                    {isSelected && !isLocking && !isShaking && <span className="absolute -right-2 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-card text-primary shadow-md lg:-right-2.5 lg:-top-2 lg:h-6 lg:w-6"><Check className="h-3 w-3 lg:h-4 lg:w-4" strokeWidth={3.6} aria-hidden /></span>}
                  </span>
                  <span
                    lang={locale}
                    className={cn("line-clamp-3 w-full hyphens-auto break-words", longest > 11 ? "text-[11px] sm:text-[13px] lg:text-sm" : "text-[12.5px] sm:text-sm lg:text-base", "leading-[1.15] sm:leading-[1.15] lg:leading-tight")}
                  >
                    {name}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="flex min-w-0 flex-col pt-2 lg:col-start-2 lg:row-start-2 lg:self-start lg:pt-0">
          {phase === "done" && summary ? (
            <AnswerDock good={summary.won} title={titleOf(summary)} points={summary.score} last onNext={handOver} className="max-lg:mt-2">
              <p>{detailOf(summary)}</p>
            </AnswerDock>
          ) : (
            <>
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  "flex min-h-10 items-center justify-center text-balance text-center text-[15px] font-semibold leading-tight lg:justify-start lg:text-left lg:text-lg",
                  feedback?.tone === "success" && "text-success",
                  feedback?.tone === "warning" && "text-amber-800 dark:text-warning",
                  feedback?.tone === "danger" && "text-danger",
                  (!feedback || feedback.tone === "muted") && "text-muted-foreground",
                )}
              >
                {feedback?.text ?? t("geogroups.selected", { n: selected.length })}
              </p>
              <div className={cn("mt-2 flex gap-2 lg:mt-3", !practice && "max-lg:pb-[max(12px,env(safe-area-inset-bottom))]")}>
                <Button variant="secondary" size="lg" className="w-14 shrink-0 rounded-2xl px-0" aria-label={t("geogroups.shuffle")} title={t("geogroups.shuffle")} disabled={busy} onClick={() => { setOrder((current) => shuffled(current)); setFeedback(null); }}>
                  <Shuffle className="h-5 w-5" aria-hidden />
                </Button>
                <Button variant="secondary" size="lg" className="w-14 shrink-0 rounded-2xl px-0" aria-label={t("geogroups.deselect")} title={t("geogroups.deselect")} disabled={busy || selected.length === 0} onClick={() => { setSelected([]); setFeedback(null); }}>
                  <X className="h-5 w-5" aria-hidden />
                </Button>
                <Button size="lg" className="min-w-0 flex-1 rounded-2xl" disabled={busy || selected.length !== 4} onClick={submit}>
                  {t("geogroups.submit")}
                  <span aria-hidden className="grid grid-cols-4 gap-1">
                    {[0, 1, 2, 3].map((index) => <span key={index} className={cn("h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-current transition-colors", index < selected.length && "bg-current")} />)}
                  </span>
                </Button>
              </div>
              {practice && (
                <Button variant="ghost" className="my-1 w-full" disabled={busy} onClick={() => revealRemaining({ found, mistakes, guesses }, t("geogroups.revealedAll"))}>
                  <Eye className="h-4 w-4" aria-hidden />{t("geogroups.revealAll")}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
