"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Eye, Info, Lightbulb, Route, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn, formatNumber } from "@/lib/utils";
import type { Locale } from "@/lib/types";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { HINT_COST, WORD_POINTS, CLEAN_BONUS, areAdjacent, checkSelection, generateTrailPuzzle, matchesTrail, trailScore, type TrailPuzzle } from "./generator";
import { PLACE_TRAILS_MESSAGES } from "./messages";

const GAME_ID = "place-trails";
/** Width of the map frame around the sheet, in cells. */
const FRAME = 0.14;

/**
 * Trail colours: light tint with dark text, deep tint with light text in dark
 * mode (at least 4.5:1 both). Places shown without being found keep their colour
 * as a dashed ring joined by a thin line instead of a filled disc. (Outline,
 * not border: the global `* { border-color }` rule outranks border utilities.)
 */
const TRAILS = [
  { fill: "bg-sky-200 text-sky-950 dark:bg-sky-800 dark:text-sky-50", line: "stroke-sky-200 dark:stroke-sky-800", ring: "outline-sky-500 dark:outline-sky-400", thin: "stroke-sky-500 dark:stroke-sky-400" },
  { fill: "bg-emerald-200 text-emerald-950 dark:bg-emerald-800 dark:text-emerald-50", line: "stroke-emerald-200 dark:stroke-emerald-800", ring: "outline-emerald-500 dark:outline-emerald-400", thin: "stroke-emerald-500 dark:stroke-emerald-400" },
  { fill: "bg-amber-200 text-amber-950 dark:bg-amber-700 dark:text-amber-50", line: "stroke-amber-200 dark:stroke-amber-700", ring: "outline-amber-500 dark:outline-amber-400", thin: "stroke-amber-500 dark:stroke-amber-400" },
  { fill: "bg-rose-200 text-rose-950 dark:bg-rose-800 dark:text-rose-50", line: "stroke-rose-200 dark:stroke-rose-800", ring: "outline-rose-500 dark:outline-rose-400", thin: "stroke-rose-500 dark:stroke-rose-400" },
  { fill: "bg-violet-200 text-violet-950 dark:bg-violet-800 dark:text-violet-50", line: "stroke-violet-200 dark:stroke-violet-800", ring: "outline-violet-500 dark:outline-violet-400", thin: "stroke-violet-500 dark:stroke-violet-400" },
  { fill: "bg-lime-200 text-lime-950 dark:bg-lime-800 dark:text-lime-50", line: "stroke-lime-200 dark:stroke-lime-800", ring: "outline-lime-500 dark:outline-lime-400", thin: "stroke-lime-500 dark:stroke-lime-400" },
  { fill: "bg-orange-200 text-orange-950 dark:bg-orange-800 dark:text-orange-50", line: "stroke-orange-200 dark:stroke-orange-800", ring: "outline-orange-500 dark:outline-orange-400", thin: "stroke-orange-500 dark:stroke-orange-400" },
  { fill: "bg-fuchsia-200 text-fuchsia-950 dark:bg-fuchsia-800 dark:text-fuchsia-50", line: "stroke-fuchsia-200 dark:stroke-fuchsia-800", ring: "outline-fuchsia-500 dark:outline-fuchsia-400", thin: "stroke-fuchsia-500 dark:stroke-fuchsia-400" },
];
const trailOf = (id: number) => TRAILS[id % TRAILS.length];

interface FoundWord { id: number; hinted: boolean }
type FeedbackTone = "found" | "wrong" | "near" | "info";
interface Feedback { tone: FeedbackTone; text: string; flag?: string; points?: number; key: number }
interface Outcome { complete: boolean; found: FoundWord[]; score: number; share: string; streak: number }

const cellCentre = (cell: number, cols: number) => `${(cell % cols) + 0.5},${Math.floor(cell / cols) + 0.5}`;

function useThemeTitle(puzzle: TrailPuzzle) {
  const { t, locale } = useT();
  const { theme } = puzzle;
  const vars: Record<string, string> = {};
  if (theme.region) vars.region = t(`placetrails.region.${theme.region}`);
  if (theme.country) {
    const country = getCountryByCca3(theme.country);
    const override = PLACE_TRAILS_MESSAGES[locale]?.[`placetrails.of.${theme.country}`];
    vars.country = override ?? t("placetrails.ofDefault", { name: country ? countryName(country, locale) : theme.country });
  }
  return t(theme.titleKey, vars);
}

/** The divided frame of a printed map, with the small crosses of its grid inside. */
function SheetFrame({ cols, rows }: { cols: number; rows: number }) {
  const width = cols + 2 * FRAME;
  const height = rows + 2 * FRAME;
  const bars: [number, number, number, number][] = [];
  for (let col = 0; col < cols; col++) bars.push([FRAME + col, (col % 2 ? height - FRAME : 0), 1, FRAME]);
  for (let row = 0; row < rows; row++) bars.push([(row % 2 ? 0 : width - FRAME), FRAME + row, FRAME, 1]);
  const crosses = Array.from({ length: (cols - 1) * (rows - 1) }, (_, index) => {
    const x = FRAME + 1 + (index % (cols - 1));
    const y = FRAME + 1 + Math.floor(index / (cols - 1));
    return `M${x - 0.07} ${y}h.14M${x} ${y - 0.07}v.14`;
  }).join("");
  return (
    <svg aria-hidden viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 h-full w-full overflow-visible">
      <rect width={width} height={height} rx=".05" className="fill-card stroke-foreground/60" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      {bars.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} className="fill-foreground/60" />)}
      <rect x={FRAME} y={FRAME} width={cols} height={rows} fill="none" className="stroke-foreground/60" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      <path d={crosses} fill="none" className="stroke-foreground/25" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PlaceTrailsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const { schedule } = useGameTimeouts();
  const { difficulty, practice } = handlers;
  const daily = isDailyVariant(handlers.variant) && !handlers.challenge;
  const [boardLocale] = useState<Locale>(locale);
  // The day the board was dealt: finishing after UTC midnight still counts for that day.
  const [dealtAt] = useState(() => new Date());
  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant: handlers.variant, difficulty, seed: handlers.seed, challenge: handlers.challenge }));
  const puzzle = useMemo(() => generateTrailPuzzle(seed, difficulty, boardLocale), [seed, difficulty, boardLocale]);
  const { rows, cols, letters, words } = puzzle;
  const multiplier = DIFFICULTY_MULTIPLIER[difficulty];
  const owner = useMemo(() => {
    const map = new Array<number>(rows * cols).fill(-1);
    for (const word of words) for (const cell of word.path) map[cell] = word.id;
    return map;
  }, [rows, cols, words]);
  const themeTitle = useThemeTitle(puzzle);
  /** Practising mistakes: only these places are open, the rest of the sheet is drawn already. */
  const only = useGameInfo()?.only;
  const open = useMemo(() => {
    const wanted = only ? words.filter((word) => only.has(word.cca3)) : words;
    return wanted.length ? wanted : words;
  }, [only, words]);

  const [found, setFound] = useState<FoundWord[]>([]);
  const [hinted, setHinted] = useState<number[]>([]);
  /** Outlined places whose first letter is marked as well. */
  const [started, setStarted] = useState<number[]>([]);
  const [selection, setSelectionState] = useState<number[]>([]);
  const [dragging, setDragging] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [over, setOver] = useState(false);
  const [final, setFinal] = useState<Outcome | null>(null);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [focusCell, setFocusCell] = useState(0);

  const selectionRef = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const gestureRef = useRef<{ id: number; down: number; dragging: boolean; x: number; y: number } | null>(null);
  const feedbackKey = useRef(0);
  const startedAt = useRef(0);
  const endedAt = useRef<number | null>(null);
  /** Set with the last place, before its trail is drawn. */
  const decided = useRef<Outcome | null>(null);
  const reported = useRef(false);
  useEffect(() => { startedAt.current = Date.now(); }, []);

  const foundIds = useMemo(() => new Set([...words.filter((word) => !open.includes(word)).map((word) => word.id), ...found.map((item) => item.id)]), [words, open, found]);
  const hintedSet = useMemo(() => new Set(hinted), [hinted]);
  const openHint = hinted.find((id) => !foundIds.has(id));
  const score = practice ? 0 : final?.score ?? trailScore({ found: found.length, hints: hinted.length, complete: over, multiplier });
  const selectedSet = new Set(selection);
  const playing = !over;
  const hintCost = formatNumber(Math.round(HINT_COST * multiplier), locale);

  function setSelection(next: number[]) {
    selectionRef.current = next;
    setSelectionState(next);
    if (next.length) setConfirmReveal(false);
  }

  function say(tone: FeedbackTone, text: string, extra?: { flag?: string; points?: number }) {
    feedbackKey.current += 1;
    setFeedback({ tone, text, ...extra, key: feedbackKey.current });
  }

  const isLocked = (cell: number) => owner[cell] >= 0 && foundIds.has(owner[cell]);

  function shareFor(list: FoundWord[]) {
    const name = t(`games.${GAME_ID}.name`);
    const level = t(`difficulty.${difficulty}`);
    const header = daily ? t("placetrails.share.daily", { name, n: dailyPuzzleNumber(dealtAt), difficulty: level }) : t("placetrails.share.endless", { name, difficulty: level });
    const marks = list.map((item) => (item.hinted ? "💡" : "🔵")).join("") + "⚪".repeat(Math.max(0, open.length - list.length));
    return `${header}\n${marks}\ngeo-nerds.com`;
  }

  /** Fixes the result at once; the closing panel follows when the last trail is drawn. */
  function complete(list: FoundWord[], gaveUp: boolean) {
    if (decided.current) return;
    endedAt.current = Date.now();
    const total = practice ? 0 : trailScore({ found: list.length, hints: hinted.length, complete: !gaveUp, multiplier });
    const share = shareFor(list);
    if (daily && !practice) writeDailyRecord(GAME_ID, difficulty, { solved: !gaveUp, score: total, share, at: Date.now() }, dealtAt);
    const outcome = { complete: !gaveUp, found: list, score: total, share, streak: daily && !practice ? dailyStreak(GAME_ID, dealtAt) : 0 };
    decided.current = outcome;
    setSelection([]);
    setConfirmReveal(false);
    setOver(true);
    if (gaveUp) { setFeedback(null); setFinal(outcome); return; }
    schedule(() => setFinal(outcome), reducedMotion ? 300 : 1100);
  }

  function submit(cells: number[]) {
    if (!playing || cells.length === 0) return;
    setSelection([]);
    const result = checkSelection(puzzle, cells, foundIds);
    if (result.kind === "short") return say("info", t("placetrails.feedback.short"));
    if (result.kind === "already") return say("info", t("placetrails.feedback.already", { name: result.word.label }));
    if (result.kind === "other-path") return say("near", t("placetrails.feedback.otherPath", { name: result.word.label }));
    if (result.kind === "longer") return say("near", t("placetrails.feedback.longer", { name: result.name }));
    if (result.kind === "stray") return say("near", t(result.fits ? "placetrails.feedback.strayFits" : "placetrails.feedback.stray", { name: result.name }));
    if (result.kind === "wrong") {
      setStreak(0);
      sound.wrong();
      haptic.error();
      return say("wrong", t("placetrails.feedback.wrong"));
    }
    const word = result.word;
    const wasHinted = hintedSet.has(word.id);
    const next = [...found, { id: word.id, hinted: wasHinted }];
    setFound(next);
    if (!wasHinted) {
      const run = streak + 1;
      setStreak(run);
      setBestStreak((best) => Math.max(best, run));
    }
    sound.correct();
    haptic.success();
    say("found", word.label, { flag: word.flag, points: practice ? undefined : Math.round(WORD_POINTS * multiplier) });
    if (next.length === open.length) complete(next, false);
  }

  /** Tap by tap: extend, go back, restart. A finished place counts at once, a tap on the last letter checks. */
  function tap(cell: number) {
    if (!playing || isLocked(cell)) return;
    setFocusCell(cell);
    const current = selectionRef.current;
    const last = current[current.length - 1];
    if (current.length && last === cell) return submit(current);
    const index = current.indexOf(cell);
    if (index >= 0) return setSelection(current.slice(0, index + 1));
    haptic.tap();
    if (current.length && areAdjacent(last, cell, cols)) {
      const next = [...current, cell];
      if (words.some((word) => !foundIds.has(word.id) && matchesTrail(next, word, letters))) return submit(next);
      return setSelection(next);
    }
    setFeedback(null);
    setSelection([cell]);
  }

  function cellAt(clientX: number, clientY: number, strict: boolean): number | null {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    const x = ((clientX - rect.left) / rect.width) * cols;
    const y = ((clientY - rect.top) / rect.height) * rows;
    const col = Math.floor(x);
    const row = Math.floor(y);
    if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
    // While dragging only the inner circle counts, so diagonal moves do not clip a neighbour.
    if (strict && (x - col - 0.5) ** 2 + (y - row - 0.5) ** 2 > 0.42 ** 2) return null;
    return row * cols + col;
  }

  function dragTo(cell: number) {
    const gesture = gestureRef.current;
    if (!gesture) return;
    let current = selectionRef.current;
    if (!gesture.dragging) {
      if (cell === gesture.down) return;
      gesture.dragging = true;
      setDragging(true);
      if (current[current.length - 1] !== gesture.down) current = [gesture.down];
      setFeedback(null);
    }
    const last = current[current.length - 1];
    if (current.length >= 2 && current[current.length - 2] === cell) current = current.slice(0, -1);
    else if (cell !== last && !current.includes(cell) && !isLocked(cell) && areAdjacent(last, cell, cols)) current = [...current, cell];
    if (current === selectionRef.current) return;
    if (current.length > selectionRef.current.length) haptic.tap();
    setSelection(current);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!playing || (event.pointerType === "mouse" && event.button !== 0)) return;
    const cell = cellAt(event.clientX, event.clientY, false);
    if (cell === null || isLocked(cell)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    gestureRef.current = { id: event.pointerId, down: cell, dragging: false, x: event.clientX, y: event.clientY };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.id !== event.pointerId || !gridRef.current) return;
    const pitch = gridRef.current.getBoundingClientRect().width / cols;
    const distance = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y);
    const steps = Math.max(1, Math.ceil(distance / (pitch / 4)));
    for (let step = 1; step <= steps; step++) {
      const cell = cellAt(gesture.x + ((event.clientX - gesture.x) * step) / steps, gesture.y + ((event.clientY - gesture.y) * step) / steps, true);
      if (cell !== null) dragTo(cell);
    }
    gesture.x = event.clientX;
    gesture.y = event.clientY;
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    gestureRef.current = null;
    setDragging(false);
    if (gesture.dragging) submit(selectionRef.current);
    else tap(gesture.down);
  }

  function onPointerCancel() {
    gestureRef.current = null;
    setDragging(false);
  }

  function moveFocus(cell: number) {
    setFocusCell(cell);
    cellRefs.current[cell]?.focus();
  }

  function onCellKeyDown(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    const row = Math.floor(cell / cols);
    const col = cell % cols;
    const moves: Record<string, number | null> = {
      ArrowUp: row > 0 ? cell - cols : null,
      ArrowDown: row < rows - 1 ? cell + cols : null,
      ArrowLeft: col > 0 ? cell - 1 : null,
      ArrowRight: col < cols - 1 ? cell + 1 : null,
      Home: row * cols,
      End: row * cols + cols - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      const target = moves[event.key];
      if (target !== null) moveFocus(target);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setSelection([]);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      setSelection(selectionRef.current.slice(0, -1));
    }
  }

  function takeHint() {
    if (!playing) return;
    setConfirmReveal(false);
    if (openHint !== undefined) {
      if (started.includes(openHint)) return say("info", t("placetrails.hintBusy"));
      setStarted([...started, openHint]);
      haptic.tap();
      return say("info", t("placetrails.feedback.first", { letter: words[openHint].word[0] }));
    }
    const candidates = words.filter((word) => !foundIds.has(word.id));
    if (!candidates.length) return;
    // The trail that starts highest on the board: predictable, and it frees the top first.
    const target = candidates.reduce((best, word) => (Math.min(...word.path) < Math.min(...best.path) ? word : best));
    setHinted([...hinted, target.id]);
    haptic.tap();
    say("info", t("placetrails.feedback.hint", { n: target.word.length }));
  }

  function reveal() {
    if (!confirmReveal) {
      setConfirmReveal(true);
      setFeedback(null);
      return;
    }
    complete(found, true);
  }

  const names = (ids: readonly number[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(ids.map((id) => words[id].label));
  const missed = over ? open.filter((word) => !foundIds.has(word.id)).map((word) => word.id) : [];

  function detailOf(outcome: Outcome) {
    const total = open.length;
    const helped = outcome.found.filter((item) => item.hinted).length;
    const parts: string[] = [];
    if (!outcome.complete) parts.push(t("placetrails.done.part", { found: outcome.found.length, total }));
    else if (helped === 0) parts.push(total === 1 ? "" : t("placetrails.done.clean", { total }), practice ? "" : t("placetrails.done.bonus", { n: formatNumber(Math.round(CLEAN_BONUS * multiplier), locale) }));
    else parts.push(total === 1 ? "" : t(helped === 1 ? "placetrails.done.oneHint" : "placetrails.done.hints", { total, n: helped }));
    if (outcome.streak > 1) parts.push(t("placetrails.streakDays", { n: outcome.streak }));
    return parts.filter(Boolean).join(" ");
  }
  const titleOf = (outcome: Outcome) => t(outcome.complete ? "placetrails.wrap.solved" : "placetrails.wrap.revealed");

  function handOver() {
    const outcome = decided.current;
    if (!outcome || reported.current) return;
    reported.current = true;
    const clean = new Set(outcome.found.filter((item) => !item.hinted).map((item) => item.id));
    const helped = new Set(outcome.found.filter((item) => item.hinted).map((item) => item.id));
    handlers.onFinish({
      score: outcome.score,
      correct: clean.size,
      total: open.length,
      bestStreak: Math.min(bestStreak, clean.size),
      durationMs: Math.max(500, (endedAt.current ?? Date.now()) - (startedAt.current || Date.now())),
      countryHits: [...new Set(outcome.found.map((item) => words[item.id].cca3))],
      mode: daily ? "daily" : "endless",
      review: open.map((word) => {
        const country = getCountryByCca3(word.cca3);
        const notes = [
          puzzle.theme.kind === "capitals" && country ? countryName(country, locale) : "",
          clean.has(word.id) ? "" : t(helped.has(word.id) ? "placetrails.status.hinted" : "placetrails.status.missed"),
        ].filter(Boolean);
        return { key: word.cca3, good: clean.has(word.id), answer: word.label, flag: word.flag, subject: notes.join(", ") || undefined };
      }),
      wrap: { title: titleOf(outcome), detail: detailOf(outcome) || undefined, share: practice ? undefined : outcome.share, daily: daily && !practice },
    });
  }
  useCommitOnLeave(handOver, { hiddenMs: 20_000 });

  const selectionText = selection.map((cell) => letters[cell]).join("");
  const drawn = over ? words : words.filter((word) => foundIds.has(word.id));
  const slots = [...words.filter((word) => !open.includes(word)).map((word) => word.id), ...found.map((item) => item.id), ...missed];
  const hintLabel = openHint === undefined ? t("placetrails.hint") : started.includes(openHint) ? t("placetrails.hint") : t("placetrails.hintFirst");
  const paidHint = openHint === undefined && !practice;
  const sheet = {
    "--cell": `min(calc(100cqw / ${cols + 2 * FRAME}), calc(100cqh / ${rows + 2 * FRAME}), 4.9rem)`,
    width: `calc(var(--cell) * ${cols + 2 * FRAME})`,
    height: `calc(var(--cell) * ${rows + 2 * FRAME})`,
  } as CSSProperties;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t(`games.${GAME_ID}.name`)} onExit={() => { if (decided.current) handOver(); else handlers.onExit(); }}
        leave={playing ? { done: found.length, total: open.length, practice, challenge: handlers.challenge } : undefined}
      >
        {!practice && <ScorePill value={score} />}
        <div aria-label={t("placetrails.foundPill", { found: found.length, total: open.length })} className="order-1 flex min-h-7 items-center gap-1 rounded-full bg-muted px-2.5 text-[13px] font-bold tabular-nums text-foreground sm:min-h-8 sm:px-3 sm:text-sm">
          <Route className="h-3.5 w-3.5" aria-hidden />
          <span>{found.length}<span className="font-medium text-muted-foreground">/{open.length}</span></span>
        </div>
        <StreakPill value={streak} />
      </GameTopBar>
      <ProgressBar value={found.length / open.length} />

      <div className="play-stage max-lg:pb-0! lg:content-center lg:gap-y-5!">
        <header className="flex min-w-0 flex-col items-center text-center lg:col-start-2 lg:row-start-1 lg:items-start lg:self-end lg:text-left">
          {daily && <p className="mb-1 hidden text-sm font-medium text-muted-foreground lg:block">{t("placetrails.dailyLine", { n: dailyPuzzleNumber(dealtAt), level: t(`difficulty.${difficulty}`) })}</p>}
          <h2 className="text-balance font-display text-[22px] font-bold leading-[1.15] sm:text-2xl lg:text-[34px] lg:leading-[1.08]">{themeTitle}</h2>

          {/* One place holder per hidden place: flags on the phone, flags with names beside the sheet. */}
          <ul aria-label={t("placetrails.places")} className="mt-2 flex flex-wrap items-center justify-center gap-1.5 lg:mt-4 lg:grid lg:w-full lg:grid-cols-2 lg:gap-2">
            {words.map((_, index) => {
              const id = slots[index];
              const word = id === undefined ? undefined : words[id];
              const lost = word && missed.includes(word.id);
              return (
                <li key={index} className={cn("lg:flex lg:min-h-11 lg:items-center lg:gap-2.5 lg:rounded-xl lg:px-2.5", word ? (lost ? cn("lg:outline-2 lg:-outline-offset-2 lg:outline-dashed", trailOf(word.id).ring) : cn("max-lg:bg-transparent!", trailOf(word.id).fill)) : "lg:outline-2 lg:-outline-offset-2 lg:outline-dashed lg:outline-foreground/15")}>
                  {word ? (
                    <motion.div initial={reducedMotion ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 480, damping: 22 }} className={cn("shrink-0", lost && "opacity-55")}>
                      <FlagImage code={word.flag} className="w-8 rounded-[4px] shadow-sm" rounded={false} />
                    </motion.div>
                  ) : <span className="block h-[21px] w-8 rounded-[4px] bg-foreground/[.07] outline-1 -outline-offset-1 outline-dashed outline-foreground/25 lg:hidden"><span className="sr-only">{t("placetrails.stillHidden")}</span></span>}
                  {word && <span className="min-w-0 truncate text-[15px] font-semibold leading-tight max-lg:sr-only">{word.label}</span>}
                  {word && lost && <span className="sr-only">{t("placetrails.status.missed")}</span>}
                </li>
              );
            })}
          </ul>

          <p className="sr-only" role="status" aria-live="polite">{final || !feedback ? "" : feedback.tone === "found" ? t("placetrails.feedback.found", { name: feedback.text }) : feedback.text}</p>
          {!final && (
            <div aria-hidden={selection.length === 0} className="flex min-h-[2.9rem] w-full items-center justify-center py-1 lg:mt-3 lg:min-h-12 lg:justify-start">
              {selection.length > 0 ? (
                <span aria-label={`${t("placetrails.selection")}: ${selectionText}`} className="max-w-full truncate rounded-full bg-primary px-4 py-1 font-display text-xl font-bold leading-tight tracking-[.1em] text-primary-foreground">{selectionText}</span>
              ) : (
                <motion.div
                  key={feedback?.key ?? "idle"} initial={false} animate={feedback?.tone === "wrong" && !reducedMotion ? { x: [0, -7, 7, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}
                  className={cn(
                    "flex items-center gap-2 text-balance text-[15px] font-semibold leading-tight",
                    !feedback && "font-medium text-muted-foreground",
                    feedback?.tone === "found" && "text-success", feedback?.tone === "wrong" && "text-danger", feedback?.tone === "near" && "text-warning",
                  )}
                >
                  {feedback?.tone === "found" ? <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden /> : feedback?.tone === "wrong" ? <X className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden /> : feedback ? <Info className="h-5 w-5 shrink-0" aria-hidden /> : null}
                  <span className="min-w-0">{feedback?.text ?? (confirmReveal ? <span className="font-semibold text-foreground">{t("placetrails.revealConfirm")}</span> : found.length === 0 ? t("placetrails.how") : open.length - found.length === 1 ? t("placetrails.oneLeft") : t("placetrails.left", { n: open.length - found.length }))}</span>
                  {!!feedback?.points && <span className="shrink-0 font-display text-lg font-bold tabular-nums leading-none">+{formatNumber(feedback.points, locale)}</span>}
                </motion.div>
              )}
            </div>
          )}
        </header>

        <div className={cn("play-picture lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[min(80dvh,42rem)]!", final && "max-lg:mt-3")}>
          <div className="relative shadow-[0_10px_30px_-14px_oklch(0.2_0.03_255/.45)]" style={sheet}>
            <SheetFrame cols={cols} rows={rows} />
            <div
              ref={gridRef} role="group" aria-label={t("placetrails.grid", { cols, rows })}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
              onContextMenu={(event) => event.preventDefault()}
              className="absolute touch-none select-none [-webkit-touch-callout:none]" style={{ inset: `calc(var(--cell) * ${FRAME})` }}
            >
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${cols} ${rows}`} aria-hidden>
                {drawn.map((word) => {
                  const isFound = foundIds.has(word.id);
                  return (
                    <motion.polyline
                      key={`${word.id}-${isFound}`} points={word.path.map((cell) => cellCentre(cell, cols)).join(" ")}
                      fill="none" strokeWidth={isFound ? 0.46 : 0.07} strokeLinecap="round" strokeLinejoin="round" className={isFound ? trailOf(word.id).line : trailOf(word.id).thin}
                      initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.12 + word.path.length * 0.06, ease: "linear" }}
                    />
                  );
                })}
                {selection.length > 1 && <polyline points={selection.map((cell) => cellCentre(cell, cols)).join(" ")} fill="none" strokeWidth={0.46} strokeLinecap="round" strokeLinejoin="round" className="stroke-primary" />}
              </svg>
              <div className="relative grid h-full w-full" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
                {letters.map((letter, cell) => {
                  const wordId = owner[cell];
                  const isFound = foundIds.has(wordId);
                  const shown = isFound || over;
                  const selected = selectedSet.has(cell);
                  const hint = !shown && hintedSet.has(wordId);
                  const first = hint && started.includes(wordId) && words[wordId].path[0] === cell;
                  const step = words[wordId]?.path.indexOf(cell) ?? 0;
                  const state = [
                    selected && t("placetrails.cell.selected"),
                    isFound && t("placetrails.cell.found", { name: words[wordId].label }),
                    !isFound && over && t("placetrails.cell.missed", { name: words[wordId].label }),
                    hint && t(first ? "placetrails.cell.first" : "placetrails.cell.hint"),
                  ].filter(Boolean).join(", ");
                  return (
                    <button
                      key={cell} ref={(element) => { cellRefs.current[cell] = element; }} type="button"
                      tabIndex={cell === focusCell ? 0 : -1} aria-pressed={playing ? selected : undefined}
                      aria-label={`${t("placetrails.cell", { letter, row: Math.floor(cell / cols) + 1, col: (cell % cols) + 1 })}${state ? `, ${state}` : ""}`}
                      onFocus={() => setFocusCell(cell)}
                      onClick={(event) => { if (event.detail === 0) tap(cell); }}
                      onKeyDown={(event) => onCellKeyDown(event, cell)}
                      className={cn("group flex items-center justify-center outline-none!", playing && !shown && "cursor-pointer")}
                    >
                      <motion.span
                        key={shown ? `shown-${cell}` : `idle-${cell}`}
                        initial={reducedMotion || !shown ? false : { scale: 0.72 }} animate={{ scale: selected ? 1.06 : 1 }}
                        transition={shown ? { type: "spring", stiffness: 420, damping: 18, delay: step * 0.06 } : { duration: 0.12 }}
                        className={cn(
                          "flex aspect-square w-[80%] items-center justify-center rounded-full font-display font-bold leading-none",
                          "group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-card",
                          shown ? (isFound ? trailOf(wordId).fill : cn("bg-card text-foreground outline-2 -outline-offset-2 outline-dashed", trailOf(wordId).ring)) : selected ? "bg-primary text-primary-foreground" : "text-foreground group-hover:bg-muted",
                          hint && !selected && "outline-2 -outline-offset-1 outline-dashed outline-amber-600 dark:outline-amber-400",
                          first && !selected && "bg-amber-200 text-amber-950 dark:bg-amber-500 dark:text-amber-950",
                        )}
                        style={{ fontSize: "calc(var(--cell) * .54)" }}
                      >
                        {letter}
                      </motion.span>
                    </button>
                  );
                })}
              </div>
              {/* The flag stands where the name starts. */}
              {drawn.filter((word) => foundIds.has(word.id)).map((word) => (
                <motion.div
                  key={word.id} aria-hidden className="pointer-events-none absolute z-10" initial={reducedMotion ? false : { scale: 0, y: -10 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 500, damping: 20, delay: 0.15 + word.path.length * 0.06 }}
                  style={{ left: `calc(var(--cell) * ${(word.path[0] % cols) + 0.01})`, top: `calc(var(--cell) * ${Math.floor(word.path[0] / cols) + 0.02})`, width: "calc(var(--cell) * .4)" }}
                >
                  <FlagImage code={word.flag} className="w-full rounded-[2px] shadow-[0_1px_3px_oklch(0.2_0.03_255/.45)]" rounded={false} />
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col pt-2 lg:col-start-2 lg:row-start-2 lg:self-start lg:pt-0">
          {final ? (
            <AnswerDock good={final.complete} title={titleOf(final)} points={final.score} last onNext={handOver} className="max-lg:mt-2">
              {detailOf(final) && <p>{detailOf(final)}</p>}
              {missed.length > 0 && <p className="lg:hidden">{t("placetrails.missedNames", { names: names(missed) })}</p>}
            </AnswerDock>
          ) : (
            <div className="flex min-h-11 items-center justify-between gap-2 max-lg:pb-[max(12px,env(safe-area-inset-bottom))] lg:justify-start">
              {selection.length > 0 && !dragging ? (
                <>
                  <Button variant="secondary" size="sm" className="rounded-full px-4" onClick={() => setSelection([])}><X className="h-4 w-4" aria-hidden />{t("placetrails.clear")}</Button>
                  <Button size="sm" className="rounded-full px-5" onClick={() => submit(selectionRef.current)}><Check className="h-4 w-4" aria-hidden />{t("placetrails.check")}</Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" size="sm" className="rounded-full px-4" onClick={takeHint} disabled={over}>
                    <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden />
                    {hintLabel}
                    {paidHint && <span className="font-medium tabular-nums text-muted-foreground"><span className="sr-only">{t("placetrails.hintCost", { n: hintCost })}</span><span aria-hidden>−{hintCost}</span></span>}
                  </Button>
                  <Button variant={confirmReveal ? "danger" : "ghost"} size="sm" className={cn("rounded-full px-4", !confirmReveal && "text-muted-foreground")} onClick={reveal} disabled={over}>
                    <Eye className="h-4 w-4" aria-hidden />{t(confirmReveal ? "placetrails.revealYes" : "placetrails.reveal")}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
