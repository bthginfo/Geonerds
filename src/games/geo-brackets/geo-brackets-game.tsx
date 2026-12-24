"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { Check, Eye, Info, Lightbulb, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, ScorePill, StreakPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { normalize } from "@/lib/fuzzy";
import { haptic } from "@/lib/haptics";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { GameLoadState } from "@/games/load-state";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import {
  PENALTY, answerName, bracketScore, chainNames, cluePrompt, countryOf, entityKey, explainMiss, generatePuzzle, isClue, isSolvable, judgeAnswer,
  parentOf, renderSentence, segmentText, sentenceStops, shareGrid, solvableClues,
  type BracketPuzzle, type Clue, type ClueOutcome, type ScoreTally, type Segment,
} from "./generator";
import { TripMap, preloadTripMap } from "./trip-map";

const GAME_ID = "geo-brackets" as const;

interface ClueState extends ClueOutcome {
  nearUsed: boolean;
  /** Wrong answers so far, for "you had that one". */
  tried: string[];
  lastWrong?: string;
  /** "given": solved in the run before, only shown while its mistakes are practised. */
  status?: "typed" | "revealed" | "given";
}
type States = Record<string, ClueState>;
type Tone = "success" | "danger" | "warning" | "info";
interface Outcome { states: States; tally: ScoreTally; score: number; share: string; streak: number }

const EMPTY_STATE: ClueState = { revealed: false, mistakes: 0, peeked: false, nearUsed: false, tried: [] };

/** One colour per nesting level, so that the two halves of a bracket find each other. */
const BRACKETS = ["text-sky-700 dark:text-sky-300", "text-amber-700 dark:text-amber-300", "text-rose-700 dark:text-rose-300", "text-violet-700 dark:text-violet-300"];

/** Names a clue across runs, whatever its place in the sentence. Lower case: the map of the run would take the code of the country in the clue for the answer. */
const clueKey = (clue: Clue) => `${clue.relation}:${entityKey(isClue(clue.input) ? clue.input.answer : clue.input)}`.toLowerCase();
const flagOf = (clue: Clue) => (clue.answer.kind === "country" || clue.answer.kind === "capital" ? countryOf(clue.answer.cca3).flag : undefined);
const codeOf = (clue: Clue) => (clue.answer.kind === "country" || clue.answer.kind === "capital" ? clue.answer.cca3 : null);

export function GeoBracketsGame(handlers: PlayHandlers) {
  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant: handlers.variant, difficulty: handlers.difficulty, seed: handlers.seed, challenge: handlers.challenge }));
  const puzzle = useMemo(() => {
    try {
      return generatePuzzle(seed, handlers.difficulty);
    } catch {
      return null;
    }
  }, [seed, handlers.difficulty]);

  return puzzle ? <BracketsBoard handlers={handlers} puzzle={puzzle} /> : <GameLoadState onExit={handlers.onExit} failed />;
}

function BracketsBoard({ handlers, puzzle }: { handlers: PlayHandlers; puzzle: BracketPuzzle }) {
  const { t, locale } = useT();
  const { difficulty, practice, challenge, onExit, onFinish } = handlers;
  const reduced = Boolean(useReducedMotion());
  const { schedule } = useGameTimeouts();
  // The day the board was dealt: finishing after UTC midnight still counts for that day.
  const [dealtAt] = useState(() => new Date());
  const daily = isDailyVariant(handlers.variant) && !challenge;
  const multiplier = DIFFICULTY_MULTIPLIER[difficulty];
  /** Practising mistakes: only these clues are open, the others are filled in already. */
  const only = useGameInfo()?.only;
  const open = useMemo(() => {
    const wanted = only ? puzzle.clues.filter((clue) => only.has(clueKey(clue))) : puzzle.clues;
    return wanted.length ? wanted : puzzle.clues;
  }, [only, puzzle]);

  const [states, setStates] = useState<States>(() => Object.fromEntries(puzzle.clues.filter((clue) => !open.includes(clue)).map((clue) => [clue.id, { ...EMPTY_STATE, status: "given" as const }])));
  const solved = useMemo(() => new Set(Object.entries(states).filter(([, state]) => state.status).map(([id]) => id)), [states]);
  const [selectedId, setSelectedId] = useState<string | null>(() => solvableClues(puzzle, solved)[0]?.id ?? null);
  const [guess, setGuess] = useState("");
  const [feedback, setFeedback] = useState<{ tone: Tone; text: string } | null>(null);
  const [tally, setTally] = useState<ScoreTally>({ wrong: 0, peeks: 0, reveals: 0 });
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  /** Solved clues in the order they were solved: the map lights up along the way. */
  const [order, setOrder] = useState<string[]>([]);
  const [final, setFinal] = useState<Outcome | null>(null);

  const startedAt = useRef(0);
  const endedAt = useRef<number | null>(null);
  /** Set with the last answer, before it has settled into the sentence. */
  const decided = useRef<Outcome | null>(null);
  const reported = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const chipRefs = useRef(new Map<string, HTMLElement>());
  const shake = useAnimationControls();

  /** Back to the answer field, unless that would open the keyboard of a phone over the sentence. */
  const focusWithKeyboard = () => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    startedAt.current = Date.now();
    preloadTripMap();
    focusWithKeyboard();
  }, []);

  const selected = puzzle.clues.find((clue) => clue.id === selectedId) ?? null;
  const selectedState = (selected && states[selected.id]) || EMPTY_STATE;
  const score = practice ? 0 : bracketScore(tally, difficulty);
  const solvedCount = open.filter((clue) => solved.has(clue.id)).length;
  const playing = solved.size < puzzle.clues.length;
  // The text keeps its size while it gets shorter; the map takes the room.
  const [length] = useState(() => segmentText(renderSentence(puzzle, locale, t, new Set())).length);

  function shareFor(nextStates: States, points: number) {
    const name = t("games.geo-brackets.name");
    const level = t(`difficulty.${difficulty}`);
    const header = daily ? `GeoNerds ${name} #${dailyPuzzleNumber(dealtAt)} (${level})` : `GeoNerds ${name} · ${t("geobrackets.shareEndless")} (${level})`;
    return [header, t("geobrackets.sharePoints", { score: formatNumber(points, locale) }), shareGrid(puzzle, nextStates), "geo-nerds.com"].join("\n");
  }

  /** Fixes the result at once, so that leaving while the route is drawn still counts. */
  function decide(nextStates: States, nextTally: ScoreTally) {
    endedAt.current = Date.now();
    const points = practice ? 0 : bracketScore(nextTally, difficulty);
    const share = shareFor(nextStates, points);
    if (daily && !practice) writeDailyRecord(GAME_ID, difficulty, { solved: nextTally.reveals === 0, score: points, share, at: Date.now() }, dealtAt);
    const outcome = { states: nextStates, tally: nextTally, score: points, share, streak: daily && !practice ? dailyStreak(GAME_ID, dealtAt) : 0 };
    decided.current = outcome;
    schedule(() => { haptic.success(); setFinal(outcome); }, reduced ? 400 : 1500);
  }

  function selectClue(id: string) {
    if (id !== selectedId) { setGuess(""); setFeedback(null); setConfirmReveal(false); haptic.tap(); }
    setSelectedId(id);
    window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  function settle(clue: Clue, how: "typed" | "revealed", nextTally: ScoreTally) {
    const nextStates = { ...states, [clue.id]: { ...(states[clue.id] ?? EMPTY_STATE), status: how, revealed: how === "revealed" } };
    const nextSolved = new Set(solved).add(clue.id);
    setStates(nextStates);
    setOrder([...order, clue.id]);
    setGuess("");
    setConfirmReveal(false);
    const parent = parentOf(puzzle, clue.id);
    const next = parent && isSolvable(parent, nextSolved) ? parent : solvableClues(puzzle, nextSolved)[0];
    setSelectedId(next?.id ?? null);
    if (nextSolved.size === puzzle.clues.length) decide(nextStates, nextTally);
  }

  function missText(value: string, clue: Clue) {
    const miss = explainMiss(value, clue);
    return t(miss === "neighbor" || miss === "inRegion" ? `geobrackets.miss.${miss}.${clue.relation}` : miss === "unknown" ? "geobrackets.wrong" : `geobrackets.miss.${miss}`, { guess: value });
  }

  function submit() {
    if (!selected || decided.current || solved.has(selected.id)) return;
    const value = guess.trim();
    if (!value) return;
    const current = states[selected.id] ?? EMPTY_STATE;
    const status = judgeAnswer(value, selected);
    setConfirmReveal(false);
    if (status === "correct") {
      const run = current.mistakes === 0 ? streak + 1 : 0;
      setStreak(run);
      setBestStreak((best) => Math.max(best, run));
      sound.correct();
      haptic.success();
      setFeedback({ tone: "success", text: t("geobrackets.correct", { answer: answerName(selected, locale, t) }) });
      settle(selected, "typed", tally);
      return;
    }
    inputRef.current?.select();
    if (status === "near" && !current.nearUsed) {
      setStates({ ...states, [selected.id]: { ...current, nearUsed: true } });
      setFeedback({ tone: "warning", text: t("geobrackets.near") });
      return;
    }
    const key = normalize(value);
    if (current.tried.includes(key)) {
      setFeedback({ tone: "warning", text: t("geobrackets.again", { guess: value }) });
      return;
    }
    setStates({ ...states, [selected.id]: { ...current, mistakes: current.mistakes + 1, tried: [...current.tried, key], lastWrong: value } });
    setTally((sum) => ({ ...sum, wrong: sum.wrong + 1 }));
    setStreak(0);
    sound.wrong();
    haptic.error();
    setFeedback({ tone: "danger", text: missText(value, selected) });
    if (!reduced) void shake.start({ x: [0, -9, 9, -6, 6, -2, 0], transition: { duration: 0.38 } });
  }

  function peek() {
    if (!selected || selectedState.peeked || solved.has(selected.id)) return;
    setStates({ ...states, [selected.id]: { ...selectedState, peeked: true } });
    setTally((sum) => ({ ...sum, peeks: sum.peeks + 1 }));
    setConfirmReveal(false);
    haptic.tap();
    setFeedback({ tone: "info", text: t("geobrackets.peekHint", { letter: firstLetter(selected) }) });
    focusWithKeyboard();
  }

  function reveal() {
    if (!selected || solved.has(selected.id)) return;
    if (!confirmReveal) { setConfirmReveal(true); return; }
    const next = { ...tally, reveals: tally.reveals + 1 };
    setTally(next);
    setStreak(0);
    haptic.tap();
    setFeedback({ tone: "info", text: t("geobrackets.revealed", { answer: answerName(selected, locale, t) }) });
    settle(selected, "revealed", next);
    focusWithKeyboard();
  }

  function handOver() {
    const outcome = decided.current;
    if (!outcome || reported.current) return;
    reported.current = true;
    const typed = open.filter((clue) => outcome.states[clue.id]?.status === "typed");
    const ids = puzzle.clues.map((clue) => clue.id);
    const path = puzzle.chains.flatMap((top) => { const code = codeOf(top); return code ? [countryOf(code).latlng as [number, number]] : []; });
    onFinish({
      score: outcome.score,
      correct: typed.length,
      total: open.length,
      bestStreak: Math.min(bestStreak, typed.length),
      durationMs: Math.max(500, (endedAt.current ?? Date.now()) - (startedAt.current || Date.now())),
      countryHits: Array.from(new Set(typed.flatMap((clue) => (clue.answer.kind === "country" ? [clue.answer.cca3] : [])))),
      mode: daily ? "daily" : "endless",
      review: open.map((clue) => ({
        key: clueKey(clue),
        good: outcome.states[clue.id]?.status === "typed",
        answer: answerName(clue, locale, t),
        subject: cluePrompt(clue, locale, t, new Set(ids.filter((id) => id !== clue.id))),
        flag: flagOf(clue),
        picked: outcome.states[clue.id]?.status === "typed" ? undefined : outcome.states[clue.id]?.lastWrong,
      })),
      wrap: { title: titleOf(outcome), detail: detailOf(outcome), share: practice ? undefined : outcome.share, daily: daily && !practice, path },
    });
  }
  useCommitOnLeave(handOver, { hiddenMs: 20_000 });

  const titleOf = (outcome: Outcome) => t(outcome.tally.reveals > 0 ? "geobrackets.helpedTitle" : "geobrackets.solvedTitle");
  function detailOf({ tally: sum, streak: days }: Outcome) {
    const parts = ([["wrong", sum.wrong], ["peeks", sum.peeks], ["reveals", sum.reveals]] as const)
      .filter(([, count]) => count > 0)
      .map(([part, count]) => t(`geobrackets.part.${part}.${count === 1 ? "one" : "other"}`, { n: count }));
    const text = parts.length ? t("geobrackets.done.with", { parts: new Intl.ListFormat(locale, { type: "conjunction" }).format(parts) }) : t("geobrackets.done.clean");
    return days > 1 ? `${text} ${t("geobrackets.streakDays", { n: days })}` : text;
  }

  const firstLetter = (clue: Clue) => answerName(clue, locale, t).charAt(0).toUpperCase();

  /** Up and down in the answer field, or any arrow on a clue, go through the open clues. */
  function step(id: string | null, delta: number) {
    const list = solvableClues(puzzle, solved);
    const index = list.findIndex((clue) => clue.id === id);
    return list[(index + delta + list.length) % list.length];
  }
  function onChipKey(event: KeyboardEvent<HTMLElement>, id: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectClue(id);
      return;
    }
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    chipRefs.current.get(step(id, delta)?.id ?? "")?.focus();
  }

  const stops = sentenceStops(renderSentence(puzzle, locale, t, solved));
  const prompt = selected ? cluePrompt(selected, locale, t, solved) : "";
  const peekCost = formatNumber(PENALTY.peek * multiplier, locale);
  const revealCost = formatNumber(PENALTY.reveal * multiplier, locale);
  const answerKind = selected?.answer.kind ?? "country";
  const lit = [...puzzle.clues.filter((clue) => states[clue.id]?.status === "given"), ...order.flatMap((id) => puzzle.clues.find((clue) => clue.id === id) ?? [])].flatMap((clue) => codeOf(clue) ?? []);

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t("games.geo-brackets.name")} onExit={() => { if (decided.current) handOver(); else onExit(); }}
        leave={playing ? { done: solvedCount, total: open.length, practice, challenge } : undefined}
      >
        {!practice && <ScorePill value={score} />}
        <StreakPill value={streak} />
        <div aria-label={t("geobrackets.cluesLabel", { solved: solvedCount, total: open.length })} className="order-1 flex min-h-7 items-center rounded-full bg-muted px-2.5 text-[13px] font-bold tabular-nums text-foreground sm:min-h-8 sm:px-3 sm:text-sm">
          <span>{solvedCount}<span className="font-medium text-muted-foreground">/{open.length}</span></span>
        </div>
      </GameTopBar>
      <ProgressBar value={solvedCount / open.length} />

      <div className="play-stage max-lg:h-[calc(100dvh-3.6rem)] max-lg:pb-0! lg:gap-x-14!">
        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:h-[min(78dvh,40rem)] lg:gap-6">
          {daily && <p className="hidden shrink-0 text-sm font-medium text-muted-foreground lg:block">{t("geobrackets.dailyLine", { n: dailyPuzzleNumber(dealtAt), level: t(`difficulty.${difficulty}`) })}</p>}
          <ol
            lang={locale} aria-label={t("geobrackets.sentence")}
            className={cn(
              "min-h-0 shrink overflow-y-auto overscroll-contain font-display font-medium [overflow-wrap:anywhere] lg:pr-1",
              length > 330 ? "text-[17px] leading-[1.5] lg:text-[22px]" : length > 230 ? "text-[19px] leading-[1.5] lg:text-2xl lg:leading-[1.5]" : "text-[21px] leading-[1.5] lg:text-[27px] lg:leading-[1.45]",
            )}
          >
            {stops.map((stop, index) => {
              const top = puzzle.chains[index];
              const done = solved.has(top.id);
              const linked = done && index < stops.length - 1 && solved.has(puzzle.chains[index + 1].id);
              const flag = flagOf(top);
              const way = chainNames(top, locale, t).slice(0, -1).map((step) => step.name);
              return (
                <li key={top.id} className="relative flex gap-3 pb-2.5 last:pb-0 lg:gap-4 lg:pb-4">
                  {index < stops.length - 1 && <span aria-hidden className={cn("absolute bottom-0 left-[15px] top-9 border-l-2 lg:left-[19px] lg:top-11", linked ? "border-solid border-primary!" : "border-dotted border-foreground/30!")} />}
                  <span aria-hidden className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-base font-bold leading-none lg:h-10 lg:w-10 lg:text-lg", done ? "bg-primary text-primary-foreground" : "bg-foreground/[.07] text-muted-foreground")}>{index + 1}</span>
                  <div className="min-w-0 flex-1 pt-px lg:pt-0.5">
                    <div>
                      {stop.lead && <span className="text-muted-foreground">{stop.lead} </span>}
                      <SentencePart segment={stop.segment} solved={solved} puzzle={puzzle} states={states} selectedId={playing ? selectedId : null} last={order.at(-1) ?? null} reduced={reduced} onSelect={selectClue} onKey={onChipKey} chipRef={(id, element) => { if (element) chipRefs.current.set(id, element); else chipRefs.current.delete(id); }} revealedMark={t("geobrackets.revealedMark")} />
                      {done && flag && <FlagImage code={flag} className="ml-1.5 inline-block w-[1.5em] rounded-[3px] align-[-0.16em]" rounded={false} />}
                      {stop.tail}
                    </div>
                    {final && <p className="font-sans text-[13px] leading-snug text-muted-foreground lg:text-sm">{t("geobrackets.way", { names: way.join(", ") })}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {/* Whatever room the shrinking sentence leaves belongs to the map. */}
          <div className="min-h-0 flex-1 [container-type:size]">
            <TripMap stops={puzzle.chains.map((top) => (solved.has(top.id) ? codeOf(top) : null))} lit={lit} className="hidden h-full rounded-2xl [@container(min-height:76px)]:block" />
          </div>
        </div>

        {final ? (
          <AnswerDock good={final.tally.reveals * 2 <= open.length} title={titleOf(final)} points={final.score} last onNext={handOver} className="max-lg:mt-3">
            <p>{detailOf(final)}</p>
          </AnswerDock>
        ) : (
          <section aria-label={t("geobrackets.yourClue")} className="z-10 -mx-4 mt-3 rounded-t-3xl bg-card px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_32px_-14px_oklch(0.2_0.03_255/.35)] sm:mx-0 sm:mb-3 sm:rounded-3xl sm:pb-4 lg:mb-0 lg:mt-0 lg:p-5 lg:shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)]">
            <h2 id="gb-prompt" className="flex min-h-[2.75rem] items-center text-pretty text-[17px] font-semibold leading-snug lg:min-h-[3.2rem] lg:text-xl lg:leading-snug">{prompt}</h2>
            <p
              id="gb-feedback" role="status" aria-live="polite"
              className={cn(
                "flex min-h-[2.4rem] items-center gap-1.5 text-pretty text-sm font-medium leading-tight",
                !feedback && "text-muted-foreground", feedback?.tone === "success" && "text-success", feedback?.tone === "danger" && "text-danger",
              )}
            >
              {feedback?.tone === "success" ? <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden /> : feedback?.tone === "danger" ? <X className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden /> : feedback ? <Info className="h-4 w-4 shrink-0" aria-hidden /> : null}
              <span className="min-w-0">{feedback?.text ?? (solvedCount === 0 && !only ? t("geobrackets.intro") : "")}</span>
            </p>
            <form className="mt-1.5 flex gap-2" onSubmit={(event) => { event.preventDefault(); submit(); }}>
              <motion.div className="min-w-0 flex-1" animate={shake}>
                <label htmlFor="gb-input" className="sr-only">{t("geobrackets.inputLabel")}</label>
                <input
                  ref={inputRef} id="gb-input" value={guess} disabled={!playing}
                  onChange={(event) => { setGuess(event.target.value); setConfirmReveal(false); }}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                    event.preventDefault();
                    const next = step(selectedId, event.key === "ArrowDown" ? 1 : -1);
                    if (next) selectClue(next.id);
                  }}
                  placeholder={selectedState.peeked && selected ? t("geobrackets.placeholderStarts", { letter: firstLetter(selected) }) : t(`geobrackets.ask.${answerKind}`)}
                  autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" aria-describedby="gb-prompt gb-feedback"
                  className="h-12 w-full rounded-xl border border-input bg-background px-3.5 text-base font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
                />
              </motion.div>
              <Button type="submit" className="h-12 shrink-0" disabled={!playing || !guess.trim()}>{t("geobrackets.check")}</Button>
            </form>
            <div className="mt-2 flex items-center justify-between gap-2 lg:mt-3 lg:justify-start">
              <Button type="button" variant="secondary" size="sm" className="whitespace-nowrap rounded-full px-3.5" onClick={peek} disabled={!playing || selectedState.peeked}>
                <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden />
                {t("geobrackets.peek")}
                {!practice && <Cost text={t("geobrackets.cost", { points: peekCost })} value={peekCost} className={confirmReveal ? "max-[379px]:hidden" : undefined} />}
              </Button>
              <Button type="button" variant={confirmReveal ? "danger" : "ghost"} size="sm" className={cn("whitespace-nowrap rounded-full px-3.5", !confirmReveal && "text-muted-foreground")} onClick={reveal} disabled={!playing}>
                <Eye className="h-4 w-4" aria-hidden />
                {t(confirmReveal ? "geobrackets.revealSure" : "geobrackets.reveal")}
                {!practice && <Cost text={t("geobrackets.cost", { points: revealCost })} value={revealCost} />}
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Cost({ text, value, className }: { text: string; value: string; className?: string }) {
  return <span className={cn("font-medium tabular-nums opacity-70", className)}><span className="sr-only">{text}</span><span aria-hidden>−{value}</span></span>;
}

/** One slot of the sentence: open clues are buttons, the clues around them wait behind coloured brackets. */
function SentencePart({ segment, solved, puzzle, states, selectedId, last, reduced, onSelect, onKey, chipRef, revealedMark }: {
  segment: Segment;
  solved: ReadonlySet<string>;
  puzzle: BracketPuzzle;
  states: States;
  selectedId: string | null;
  last: string | null;
  reduced: boolean;
  onSelect: (id: string) => void;
  onKey: (event: KeyboardEvent<HTMLElement>, id: string) => void;
  chipRef: (id: string, element: HTMLElement | null) => void;
  revealedMark: string;
}) {
  const render = (part: Segment, key: string, level: number, onFill = false): ReactNode => {
    if (part.type === "text") return <span key={key}>{part.text}</span>;
    if (part.type === "given") return <span key={key} className="font-bold">{part.text}</span>;
    if (part.type === "answer") {
      const revealed = states[part.id]?.revealed;
      return (
        <span key={key}>
          {part.prefix}
          <motion.span
            initial={part.id === last && !reduced ? { opacity: 0, scale: 0.6, y: 6 } : false} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 460, damping: 20 }}
            className={cn("inline-block font-bold leading-[1.15]", onFill ? "" : revealed ? "underline decoration-dotted decoration-2 underline-offset-4" : "text-success")}
          >
            {part.name}
            {revealed && <span className="sr-only"> ({revealedMark})</span>}
          </motion.span>
          {part.suffix}
        </span>
      );
    }
    const clue = puzzle.clues.find((entry) => entry.id === part.id);
    const open = Boolean(clue && isSolvable(clue, solved));
    const chosen = open && part.id === selectedId;
    const children = part.children.map((child, index) => render(child, `${key}.${index}`, level + 1, chosen));
    const bracket = (char: string) => <span aria-hidden className={cn("font-bold", chosen ? "opacity-80" : BRACKETS[level % BRACKETS.length])}>{char}</span>;
    if (!open) return <span key={key}>{bracket("[")}{children}{bracket("]")}</span>;
    return (
      <span
        key={key} ref={(element) => chipRef(part.id, element)} role="button" tabIndex={0} aria-pressed={chosen}
        onClick={() => onSelect(part.id)} onKeyDown={(event) => onKey(event, part.id)}
        className={cn(
          "cursor-pointer rounded-md px-1 py-0.5 outline-none transition-colors duration-200 [-webkit-box-decoration-break:clone] [box-decoration-break:clone] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          chosen ? "bg-primary text-primary-foreground" : "bg-primary/15 hover:bg-primary/25",
        )}
      >
        {bracket("[")}{children}{bracket("]")}
      </span>
    );
  };
  return render(segment, "s", 0);
}
