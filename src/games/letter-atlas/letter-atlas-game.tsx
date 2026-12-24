"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, ArrowUp, Check, CornerDownLeft, Crosshair, Delete, Lightbulb } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { GameTopBar, ProgressBar, RoundPill, ScorePill } from "@/components/game/hud";
import { preloadLocator } from "@/components/game/locator-globe";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { rememberAnswers } from "@/games/recent";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { inSubregion } from "@/lib/regions";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import type { Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { CompassDial } from "./compass-dial";
import {
  COMPASS_POINTS, HINT_COST, KEYBOARD_ROWS, MAX_HINTS, evaluateGuess, freshTarget, keyboardStates, maxTries, normalizeLetters, shareRow,
  solvedScore, targetForSeed, targetWord, type GeoClue, type GuessRow, type LetterState,
} from "./generator";

const GAME_ID = "letter-atlas";
type Phase = "playing" | "revealing" | "done";
type Translate = (key: string, vars?: Record<string, string | number>) => string;

const TILE_STYLES: Record<LetterState, string> = {
  correct: "border-emerald-700 bg-emerald-700 text-white",
  present: "border-amber-400 bg-amber-400 text-amber-950",
  absent: "border-slate-500 bg-slate-500 text-white dark:border-slate-600 dark:bg-slate-600",
};

const KEY_STYLES: Record<LetterState, string> = {
  correct: "bg-emerald-700 text-white",
  present: "bg-amber-400 text-amber-950",
  absent: "bg-foreground/[.07] text-muted-foreground/75 shadow-none",
};

interface Outcome {
  solved: boolean;
  score: number;
  share: string;
  streak: number;
  tries: number;
}

function StateIcon({ state, className }: { state: LetterState; className?: string }) {
  if (state === "correct") return <Check className={className} strokeWidth={3.4} aria-hidden />;
  if (state === "present") return <ArrowLeftRight className={className} strokeWidth={3.4} aria-hidden />;
  return null;
}

function placeLabel(row: GuessRow, locale: Locale, t: Translate): string {
  const country = getCountryByCca3(row.entry.cca3);
  if (!country) return row.word;
  const name = countryName(country, locale);
  return row.entry.kind === "capital" ? t("letteratlas.capitalPlace", { capital: capitalLabel(country, locale), country: name }) : name;
}

/** One letter plate; it turns over when the guess is checked. */
function Tile({ letter, state, index, reduced, ghost, active, celebrate, solution }: {
  letter?: string;
  state?: LetterState;
  index: number;
  reduced: boolean;
  ghost?: string;
  active?: boolean;
  celebrate?: boolean;
  /** Part of the answer, spelled out after an unsolved round. */
  solution?: boolean;
}) {
  const face = "absolute inset-0 flex items-center justify-center rounded-[min(20%,12px)] border-2 font-display font-bold leading-none uppercase [backface-visibility:hidden]";
  return (
    <motion.div
      className="relative [perspective:640px]"
      initial={false}
      animate={celebrate && !reduced ? { y: [0, -10, 0] } : { y: 0 }}
      transition={{ duration: 0.35, delay: celebrate ? 0.45 + index * 0.12 : 0 }}
    >
      <motion.div
        className="absolute inset-0 [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateX: state ? 180 : 0 }}
        transition={{ duration: reduced ? 0 : 0.42, delay: reduced ? 0 : index * 0.11, ease: "easeInOut" }}
      >
        <motion.div
          key={letter ?? "empty"}
          initial={letter && !reduced && !state ? { scale: 0.86 } : false}
          animate={{ scale: 1 }}
          transition={{ duration: 0.12 }}
          className={cn(face, solution ? "border-primary bg-card text-primary" : letter ? "border-foreground/55 bg-card text-foreground" : active ? "border-primary/45 bg-card" : "border-transparent bg-foreground/[.06]")}
        >
          {letter ?? (ghost && <span className="text-muted-foreground/60">{ghost}</span>)}
        </motion.div>
        <div className={cn(face, "[transform:rotateX(180deg)]", state ? TILE_STYLES[state] : "border-border bg-card")}>
          {letter}
          {state && <StateIcon state={state} className="absolute right-[7%] top-[7%] h-[24%] w-[24%] opacity-90" />}
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Distance and direction of an older guess, next to its letters. */
function ClueCell({ clue, delay, reduced, locale, t }: { clue: GeoClue; delay: number; reduced: boolean; locale: Locale; t: Translate }) {
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, delay: reduced ? 0 : delay }}
      className="flex h-full flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold leading-none tabular-nums lg:flex-row lg:gap-1.5 lg:text-sm"
      title={clue.compass ? t("letteratlas.toward", { dir: t(`letteratlas.dir.${clue.compass}`) }) : undefined}
    >
      {clue.km === 0 || !clue.compass
        ? <Crosshair className="h-5 w-5 text-success lg:h-6 lg:w-6" strokeWidth={2.6} aria-hidden />
        : (
          <>
            <ArrowUp className="h-[18px] w-[18px] shrink-0 text-primary lg:h-6 lg:w-6" strokeWidth={3} style={{ transform: `rotate(${COMPASS_POINTS.indexOf(clue.compass) * 45}deg)` }} aria-hidden />
            <span className="whitespace-nowrap">{formatNumber(clue.km, locale)} km</span>
          </>
        )}
    </motion.div>
  );
}

function Keyboard({ layout, states, disabled, onLetter, onEnter, onBackspace, ready, t }: {
  layout: string[];
  states: Record<string, LetterState>;
  disabled: boolean;
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  /** All letters are in: the check key stands out. */
  ready: boolean;
  t: Translate;
}) {
  const base = "flex h-[clamp(2.4rem,7dvh,3.1rem)] min-w-0 flex-1 select-none items-center justify-center rounded-lg font-display text-lg font-bold uppercase shadow-[0_1px_2px_oklch(0.2_0.02_255/.16)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary enabled:active:brightness-90 disabled:opacity-60 sm:text-xl";
  const plain = "bg-card text-foreground enabled:hover:bg-muted dark:bg-muted dark:enabled:hover:bg-muted/70";
  return (
    <div role="group" aria-label={t("letteratlas.keyboard")} className="-mx-2 flex flex-col gap-1.5 lg:mx-0">
      {layout.map((row, rowIndex) => (
        <div key={row} className="flex justify-center gap-1 sm:gap-1.5">
          {rowIndex === 1 && <span className="flex-[0.5]" aria-hidden />}
          {rowIndex === 2 && (
            <button type="button" data-letter-key disabled={disabled} onClick={onEnter} aria-label={t("letteratlas.enterLabel")}
              className={cn(base, "flex-[1.6] px-1 text-[15px] normal-case sm:text-base", ready ? "bg-primary text-primary-foreground" : plain)}>
              <CornerDownLeft className="h-5 w-5 shrink-0 min-[350px]:hidden" aria-hidden /><span className="truncate max-[349px]:hidden">{t("letteratlas.enter")}</span>
            </button>
          )}
          {row.split("").map((letter) => {
            const state = states[letter];
            return (
              <button key={letter} type="button" data-letter-key disabled={disabled} onClick={() => onLetter(letter)}
                aria-label={state ? `${letter}, ${t(`letteratlas.state.${state}`)}` : letter} className={cn(base, state ? KEY_STYLES[state] : plain)}>
                {letter}
              </button>
            );
          })}
          {rowIndex === 2 && (
            <button type="button" data-letter-key disabled={disabled} onClick={onBackspace} aria-label={t("letteratlas.backspace")} className={cn(base, "flex-[1.6]", plain)}>
              <Delete className="h-5 w-5" aria-hidden />
            </button>
          )}
          {rowIndex === 1 && <span className="flex-[0.5]" aria-hidden />}
        </div>
      ))}
    </div>
  );
}

export function LetterAtlasGame(handlers: PlayHandlers) {
  const { difficulty, variant, practice, seed, challenge, recent, onFinish, onExit } = handlers;
  const { t, locale } = useT();
  const reduced = Boolean(useReducedMotion());
  // The answer's spelling is fixed for the run, even if the language is switched mid-game.
  const [wordLocale] = useState<Locale>(locale);
  const daily = isDailyVariant(variant) && !(challenge && seed);
  // The day the board was dealt: finishing after UTC midnight still counts for that day.
  const [dealtAt] = useState(() => new Date());
  const [runSeed] = useState(() => puzzleSeed(GAME_ID, { variant, difficulty, seed, challenge }));
  const target = useMemo(() => (!daily && !challenge && recent?.seen.length ? freshTarget(runSeed, difficulty, recent.seen) : targetForSeed(runSeed, difficulty)), [runSeed, difficulty, daily, challenge, recent]);
  const answer = useMemo(() => targetWord(target, wordLocale), [target, wordLocale]);
  const tries = maxTries(difficulty);
  const length = answer.length;
  const multiplier = DIFFICULTY_MULTIPLIER[difficulty];
  const targetName = countryName(target, locale);
  const capital = capitalLabel(target, locale);
  const place = inSubregion(target.subregion || target.region, locale);

  const [rows, setRows] = useState<GuessRow[]>([]);
  /** Rows whose letters have turned over; the compass and the keys follow them. */
  const [turned, setTurned] = useState(0);
  const [current, setCurrent] = useState("");
  const [phase, setPhase] = useState<Phase>("playing");
  const [hints, setHints] = useState(0);
  const [giveUp, setGiveUp] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "error" | "info" } | null>(null);
  const [srMessage, setSrMessage] = useState("");
  const [final, setFinal] = useState<Outcome | null>(null);
  const startedAt = useRef(0);
  const endedAt = useRef<number | null>(null);
  /** Set with the deciding guess, before the letters have turned over. */
  const decided = useRef<Outcome | null>(null);
  const reported = useRef(false);
  const shake = useAnimationControls();
  const { schedule } = useGameTimeouts();
  useEffect(() => { startedAt.current = Date.now(); preloadLocator(); }, []);

  const seen = useMemo(() => rows.slice(0, turned), [rows, turned]);
  const keyStates = useMemo(() => keyboardStates(seen), [seen]);
  const clues = useMemo(() => seen.flatMap((row) => (row.clue ? [row.clue] : [])), [seen]);
  const lastRow = seen.at(-1);
  const potential = solvedScore(rows.length + 1, tries, hints, difficulty);
  const turnMs = reduced ? 0 : 420 + length * 110;
  const firstLetter = answer[0];
  const playing = phase === "playing";

  function buildShare(finalRows: GuessRow[], won: boolean) {
    const game = t(`games.${GAME_ID}.name`);
    const level = t(`difficulty.${difficulty}`);
    const header = daily ? `GeoNerds ${game} #${dailyPuzzleNumber(dealtAt)} (${level})` : `GeoNerds ${game} · ${t("letteratlas.endless")} (${level})`;
    const tally = `${won ? finalRows.length : "X"}/${tries}${hints ? ` · 💡${hints}` : ""}`;
    return [header, tally, ...finalRows.map((row) => shareRow(row, (km) => formatNumber(km, locale))), "geo-nerds.com"].join("\n");
  }

  /** Fixes the result at once, so that leaving during the last turn still counts. */
  function decide(finalRows: GuessRow[], won: boolean): Outcome {
    const score = practice || !won ? 0 : solvedScore(finalRows.length, tries, hints, difficulty);
    const share = buildShare(finalRows, won);
    endedAt.current = Date.now();
    if (daily && !practice) writeDailyRecord(GAME_ID, difficulty, { solved: won, score, share, at: Date.now() }, dealtAt);
    // Endless rounds bring other countries for a while.
    if (!challenge) rememberAnswers(GAME_ID, [{ key: target.cca3, good: won }]);
    decided.current = { solved: won, score, share, streak: daily && !practice ? dailyStreak(GAME_ID, dealtAt) : 0, tries: finalRows.length };
    return decided.current;
  }

  function show(outcome: Outcome) {
    if (outcome.solved) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    setFinal(outcome);
    setPhase("done");
  }

  function reject(text: string) {
    setNotice({ text, tone: "error" });
    setSrMessage(text);
    haptic.error();
    if (!reduced) void shake.start({ x: [0, -9, 9, -7, 7, -3, 0], transition: { duration: 0.38 } });
  }

  function typeLetters(letters: string) {
    if (!playing) return;
    setCurrent((value) => (value + letters).slice(0, length));
    setGiveUp(false);
    if (notice?.tone === "error") setNotice(null);
  }

  function backspace() {
    if (!playing) return;
    setCurrent((value) => value.slice(0, -1));
    if (notice?.tone === "error") setNotice(null);
  }

  function summaryFor(row: GuessRow, left: number) {
    const count = (state: LetterState) => row.states.filter((value) => value === state).length;
    const label = placeLabel(row, locale, t);
    const parts = [t("letteratlas.summary", { word: row.word, correct: count("correct"), present: count("present") })];
    if (row.clue?.km === 0) parts.push(t("letteratlas.summaryHere", { place: label }));
    else if (row.clue?.compass) parts.push(t("letteratlas.summaryGeo", { place: label, km: formatNumber(row.clue.km, locale), dir: t(`letteratlas.dir.${row.clue.compass}`) }));
    if (left > 0 && row.word !== answer) parts.push(left === 1 ? t("letteratlas.triesLeftOne") : t("letteratlas.triesLeft", { n: left }));
    return parts.join(" ");
  }

  function submit() {
    if (!playing) return;
    if (current.length < length) return reject(t("letteratlas.tooShort", { n: length }));
    if (rows.some((row) => row.word === current)) return reject(t("letteratlas.again"));
    const row = evaluateGuess(current, target, wordLocale);
    if (!row) return reject(t(wordLocale === "de" && /[AOU]E/.test(current) ? "letteratlas.invalidUmlaut" : "letteratlas.invalid", { n: length }));
    const next = [...rows, row];
    const won = row.word === answer;
    setRows(next);
    setCurrent("");
    setGiveUp(false);
    haptic.tap();
    setSrMessage(summaryFor(row, tries - next.length));
    if (!won && row.entry.cca3 === target.cca3) setNotice({ text: t(row.entry.kind === "capital" ? "letteratlas.capitalOfTarget" : "letteratlas.sameCountry"), tone: "info" });
    else setNotice(null);
    if (!won && next.length < tries) {
      schedule(() => setTurned((value) => Math.max(value, next.length)), turnMs);
      return;
    }
    const outcome = decide(next, won);
    setPhase("revealing");
    schedule(() => setTurned(next.length), turnMs);
    schedule(() => show(outcome), turnMs + (won && !reduced ? 700 : 350));
  }

  function help() {
    if (!playing) return;
    if (hints >= MAX_HINTS) {
      // Nobody has to type names until the tries are used up.
      if (!giveUp) { setGiveUp(true); setNotice({ text: t("letteratlas.giveUpAsk"), tone: "info" }); setSrMessage(t("letteratlas.giveUpAsk")); return; }
      show(decide(rows, false));
      return;
    }
    const next = hints + 1;
    setHints(next);
    setNotice(null);
    setSrMessage(next === 1 ? t("letteratlas.hintRegionText", { region: place }) : t("letteratlas.hintFirstText", { letter: firstLetter }));
    haptic.tap();
  }

  function handOver() {
    const outcome = decided.current;
    if (!outcome || reported.current) return;
    reported.current = true;
    onFinish({
      score: outcome.score,
      correct: outcome.solved ? 1 : 0,
      total: 1,
      bestStreak: outcome.solved ? 1 : 0,
      durationMs: Math.max(500, (endedAt.current ?? Date.now()) - (startedAt.current || Date.now())),
      countryHits: outcome.solved ? [target.cca3] : [],
      mode: daily ? "daily" : "endless",
      wrap: {
        title: titleOf(outcome),
        detail: `${t("letteratlas.wrapAnswer", { name: targetName })}${detailOf(outcome) ? ` ${detailOf(outcome)}` : ""}`,
        share: practice ? undefined : outcome.share,
        daily: daily && !practice,
      },
    });
  }
  useCommitOnLeave(handOver, { hiddenMs: 20_000 });

  const titleOf = (outcome: Outcome) => (outcome.solved ? t("letteratlas.solvedTitle", { n: outcome.tries, total: tries }) : t("letteratlas.failedTitle"));
  const detailOf = (outcome: Outcome) => [hints ? t(hints === 1 ? "letteratlas.hintTaken" : "letteratlas.hintsTaken", { n: hints }) : "", outcome.streak > 1 ? t("letteratlas.streak", { n: outcome.streak }) : ""].filter(Boolean).join(" ");

  // Physical keyboard: letters, Backspace, Enter. The listener always calls the latest handlers.
  const input = useRef({ typeLetters, backspace, submit });
  useEffect(() => { input.current = { typeLetters, backspace, submit }; });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const element = event.target instanceof HTMLElement ? event.target : null;
      if (element?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const onGameKey = Boolean(element?.closest("[data-letter-key]"));
      if (event.key === "Enter") {
        // Enter on another focused control (hint, continue) keeps its normal meaning.
        if (!onGameKey && element?.closest("button, a, [role='button']")) return;
        event.preventDefault();
        if (!event.repeat) input.current.submit();
        return;
      }
      if (event.key === "Backspace") {
        event.preventDefault();
        input.current.backspace();
        return;
      }
      if (event.key.length > 2) return;
      const letters = normalizeLetters(event.key);
      if (!letters) return;
      event.preventDefault();
      // Typing means playing: release focus from the hint button so Enter submits instead of re-triggering it.
      if (!onGameKey && element?.closest("button, a")) element.blur();
      input.current.typeLetters(letters);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const guessed = lastRow ? getCountryByCca3(lastRow.entry.cca3) : undefined;
  // The capital of the answer: say so, but leave naming the country to the player.
  const ownCapital = lastRow?.entry.kind === "capital" && lastRow.entry.cca3 === target.cca3;
  const known = [hints > 0 && place, hints > 1 && t("letteratlas.startsWith", { letter: firstLetter })].filter(Boolean).join(", ");
  const cost = formatNumber(HINT_COST * multiplier, locale);
  const helpLabel = hints === 0 ? t("letteratlas.hintRegion") : hints === 1 ? t("letteratlas.hintFirst") : giveUp ? t("letteratlas.giveUpSure") : t("letteratlas.giveUp");
  // At the end the empty rows go, and an unsolved round spells out the answer.
  const shown = final ? rows.length + (final.solved ? 0 : 1) : tries;
  const board = {
    "--tile": `min(calc((100cqw - var(--clue) - ${length * 4}px) / ${length}), calc((100cqh - ${(tries - 1) * 5}px) / ${tries}), var(--most))`,
    "--row": `min(calc((100cqh - ${(shown - 1) * 5}px) / ${shown}), calc(var(--tile) * 1.4), var(--most))`,
    fontSize: "calc(min(var(--tile), var(--row)) * .64)",
  } as React.CSSProperties;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t(`games.${GAME_ID}.name`)} onExit={() => { if (decided.current) handOver(); else onExit(); }}
        leave={playing ? { done: rows.length, total: tries, practice, challenge } : undefined}
      >
        <RoundPill current={Math.min(rows.length + (playing ? 1 : 0), tries) || 1} total={tries} />
        {!practice && <ScorePill value={final?.score ?? 0} />}
      </GameTopBar>
      <ProgressBar value={rows.length / tries} />

      <div className="play-stage max-lg:pb-0! lg:content-center lg:gap-y-4!">
        <header className={cn("flex min-h-[5.5rem] items-center gap-3 pb-2 lg:col-start-2 lg:row-start-1 lg:gap-6 lg:self-end lg:pb-2", final && "max-lg:hidden")}>
          <div className="min-w-0 flex-1">
            <h2 className={cn("text-balance font-display text-[22px] font-bold leading-[1.1] sm:text-2xl lg:text-[32px] lg:leading-[1.05]", lastRow && "sr-only")}>{t("letteratlas.question", { n: length })}</h2>
            {lastRow ? (
              <div aria-hidden>
                <div className="flex items-center gap-2 text-sm font-medium leading-tight text-muted-foreground lg:text-base">
                  {guessed && !ownCapital && <FlagImage code={guessed.flag} className="w-7 shrink-0 rounded-[4px]" rounded={false} />}
                  <span className="min-w-0 text-balance">{ownCapital ? capital : lastRow.clue?.km === 0 ? placeLabel(lastRow, locale, t) : t("letteratlas.from", { place: placeLabel(lastRow, locale, t) })}</span>
                </div>
                <p className="mt-1 text-balance font-display text-[22px] font-bold leading-[1.1] lg:text-[32px] lg:leading-[1.05]">
                  {lastRow.clue?.compass
                    ? t("letteratlas.go", { km: formatNumber(lastRow.clue.km, locale), dir: t(`letteratlas.dir.${lastRow.clue.compass}`) })
                    : t(lastRow.word === answer ? "letteratlas.exact" : ownCapital ? "letteratlas.capitalHere" : "letteratlas.here")}
                </p>
              </div>
            ) : <p className="mt-1 text-sm leading-snug text-muted-foreground lg:mt-2 lg:text-base">{t("letteratlas.how")}</p>}
          </div>
          <CompassDial clues={clues} locale={locale} className="h-[84px] w-[84px] drop-shadow-[0_6px_14px_oklch(0.2_0.03_255/.16)] lg:h-36 lg:w-36" />
        </header>

        <div className="play-picture lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[min(76dvh,38rem)]!">
          <div aria-label={t("letteratlas.board")} role="group" className="grid content-center gap-[5px] [--clue:3.75rem] [--most:4.4rem] lg:[--clue:6.25rem] lg:[--most:5.4rem]" style={board}>
            {Array.from({ length: shown }, (_, rowIndex) => {
              const row = rows[rowIndex];
              const isCurrent = playing && rowIndex === rows.length;
              const solution = Boolean(final) && !row;
              const letters = row ? row.word : solution ? answer : isCurrent ? current : "";
              const isLast = rowIndex === rows.length - 1;
              const label = row
                ? `${t("letteratlas.row", { n: rowIndex + 1 })}: ${row.word.split("").map((letter, index) => `${letter} ${t(`letteratlas.state.${row.states[index]}`)}`).join(", ")}`
                : isCurrent && current
                  ? t("letteratlas.rowTyping", { n: rowIndex + 1, letters: current.split("").join(" "), count: current.length, total: length })
                  : solution ? t("letteratlas.wrapAnswer", { name: targetName }) : t("letteratlas.rowEmpty", { n: rowIndex + 1 });
              return (
                <motion.div key={rowIndex} role="group" aria-label={label} animate={isCurrent ? shake : undefined} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${length}, var(--tile)) var(--clue)`, height: "var(--row)" }}>
                  {Array.from({ length }, (_, index) => (
                    <Tile
                      key={index} index={index} letter={letters[index]} state={row?.states[index]} reduced={reduced} active={isCurrent} solution={solution}
                      ghost={isCurrent && index === 0 && hints > 1 ? firstLetter : undefined}
                      celebrate={Boolean(row && isLast && row.word === answer)}
                    />
                  ))}
                  {row?.clue && <ClueCell clue={row.clue} delay={isLast ? turnMs / 1000 : 0} reduced={reduced} locale={locale} t={t} />}
                </motion.div>
              );
            })}
          </div>
        </div>

        <p className="sr-only" aria-live="polite" role="status">{srMessage}</p>

        <div className="flex min-w-0 flex-col pt-1.5 lg:col-start-2 lg:row-start-2 lg:self-start lg:pt-0">
          {final ? (
            <AnswerDock good={final.solved} title={titleOf(final)} answer={targetName} flag={target.flag} place={target} points={final.score} last onNext={handOver} className="max-lg:mt-2">
              <p>{capital ? t("letteratlas.fact", { capital, region: place }) : t("letteratlas.factNoCapital", { region: place })}{detailOf(final) && ` ${detailOf(final)}`}</p>
            </AnswerDock>
          ) : (
            <div className="pb-[max(12px,env(safe-area-inset-bottom))]">
              <div className="mb-1.5 flex min-h-[3.1rem] items-center gap-3">
                <div className="min-w-0 flex-1 text-sm leading-tight lg:text-[15px]" aria-hidden>
                  {notice
                    ? <p className={cn("text-pretty font-semibold", notice.tone === "error" && "text-danger")}>{notice.text}</p>
                    : (
                      <>
                        {known && <p className="font-semibold first-letter:uppercase">{known}</p>}
                        {practice
                          ? <p className="text-muted-foreground">{t("letteratlas.practice")}</p>
                          : !known && rows.length === 1
                            ? <p className="text-pretty text-muted-foreground">{t("letteratlas.legend")}</p>
                            : <p className="text-muted-foreground"><strong className="font-display text-lg font-bold tabular-nums leading-none text-primary">{formatNumber(potential, locale)}</strong> {t("letteratlas.worth")}</p>}
                      </>
                    )}
                </div>
                <Button variant="secondary" size="sm" onClick={help} disabled={!playing} className="shrink-0 rounded-full px-3.5">
                  {hints < MAX_HINTS && <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden />}
                  {helpLabel}
                  {!practice && hints < MAX_HINTS && <span className="font-medium tabular-nums text-muted-foreground"><span className="sr-only">{t("letteratlas.hintCost", { n: cost })}</span><span aria-hidden>−{cost}</span></span>}
                </Button>
              </div>
              <Keyboard layout={KEYBOARD_ROWS[wordLocale]} states={keyStates} disabled={!playing} ready={current.length === length} onLetter={typeLetters} onEnter={submit} onBackspace={backspace} t={t} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
