"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Copy, Dices } from "lucide-react";
import type { PlayHandlers, PlayResult } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, LivesPill, ProgressBar, ScorePill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { FocusCard, GridBoard } from "./board";
import { clueFact, clueLabel } from "./clues";
import { exampleSolution, generateGrid, matchesGridConstraint, validateGridEntry } from "./generator";
import { CountrySearch } from "./search";

const MAX_LIVES = { easy: 4, medium: 3, hard: 2 } as const;
const CELL_POINTS = { easy: 80, medium: 110, hard: 140 } as const;
type Answers = Readonly<Record<number, string>>;
type Message = { text: string; tone: "plain" | "good" | "bad" };

/** The board of the last run: "practise mistakes" keeps what the player had solved. */
let lastRun: { seed: number; answers: Answers } | null = null;

function seedFromUrl(): number | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("seed");
  return raw && /^\d+$/.test(raw) ? Number(raw) >>> 0 : null;
}

const seedFrom = (text: string) => Math.floor(createSeededRandom(`${text}:grid`)() * 0xffffffff) >>> 0;

/** Keeps the address shareable; `null` removes the board so the next run deals a new one. */
function writeSeedToUrl(seed: number | null) {
  const url = new URL(window.location.href);
  if (seed === null) url.searchParams.delete("seed");
  else url.searchParams.set("seed", String(seed));
  window.history.replaceState(null, "", url);
}

const WIDE = "(min-width: 1024px)";
/** On a wide screen the search is always open, on a phone it takes the place of the board. */
const useWide = () => useSyncExternalStore((notify) => { const query = window.matchMedia(WIDE); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); }, () => window.matchMedia(WIDE).matches, () => false);

export function GridGame({ difficulty, practice, seed: runSeed, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const wide = useWide();
  const only = useGameInfo()?.only;
  const [start] = useState(() => {
    const missed = [...(only ?? [])].map((key) => key.split(":").map(Number)).filter(([seed, index]) => Number.isInteger(seed) && index >= 0 && index < 9);
    if (!missed.length) return { seed: seedFromUrl() ?? seedFrom(runSeed ?? newRunSeed()), answers: {} as Answers, total: 9 };
    const [boardSeed] = missed[0], open = new Set(missed.map(([, index]) => index));
    const known = lastRun?.seed === boardSeed ? lastRun.answers : generateGrid(COUNTRIES, difficulty, boardSeed).witness;
    const answers: Answers = Object.fromEntries(Object.entries(known).filter(([index]) => !open.has(Number(index))));
    return { seed: boardSeed, answers, total: 9 - Object.keys(answers).length };
  });
  const [seed, setSeed] = useState(start.seed);
  useEffect(() => { writeSeedToUrl(seed); }, [seed]);
  const puzzle = useMemo(() => generateGrid(COUNTRIES, difficulty, seed), [difficulty, seed]);

  const [answers, setAnswers] = useState<Answers>(start.answers);
  const [examples, setExamples] = useState<Answers>({});
  const [lives, setLives] = useState<number>(MAX_LIVES[difficulty]);
  const [score, setScore] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [latest, setLatest] = useState<number | null>(null);
  const [wrong, setWrong] = useState<{ index: number; id: number } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [phase, setPhase] = useState<"playing" | "solved" | "failed">("playing");
  const [showDock, setShowDock] = useState(false);
  const run = useRef({ started: Date.now(), errors: 0, tries: {} as Record<number, string[]>, over: false, best: 0, streak: 0 });
  const pending = useRef<PlayResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { schedule } = useGameTimeouts();

  const over = phase !== "playing";
  const used = useMemo(() => new Set(Object.values(answers)), [answers]);
  const filled = used.size, solvedHere = filled - (9 - start.total);
  const firstOpen = puzzle.cells.findIndex((_, index) => !answers[index]);
  const selected = over ? null : chosen ?? (wide && firstOpen >= 0 ? firstOpen : null);
  const left = (index: number) => puzzle.cells[index].candidates.filter((code) => !used.has(code)).length;
  const cluesOf = (index: number) => [puzzle.rows[Math.floor(index / 3)], puzzle.columns[index % 3]];
  const name = (code: string) => countryName(getCountryByCca3(code)!, locale);

  function finish(next: Answers, points: number, solved: boolean) {
    const { current: state } = run;
    if (state.over) return;
    state.over = true;
    setPhase(solved ? "solved" : "failed"); setChosen(null);
    if (solved) sound.finish();
    // The finished board used to stay in the address, so "Play again" dealt it once more.
    writeSeedToUrl(null);
    lastRun = { seed, answers: next };
    const possible = solved ? {} : exampleSolution(puzzle, COUNTRIES, next);
    setExamples(possible);
    const correct = Object.keys(next).length - (9 - start.total);
    pending.current = {
      score: practice ? 0 : Math.max(0, points), correct, total: start.total, bestStreak: state.best, durationMs: Math.max(500, Date.now() - state.started),
      mode: `seed:${seed}${Object.keys(next).length === 9 && state.errors === 0 ? ";flawless" : ""}`,
      countryHits: Object.entries(next).filter(([index]) => !start.answers[Number(index)]).map(([, code]) => code),
      review: puzzle.cells.flatMap((_, index) => {
        if (start.answers[index]) return [];
        const code = next[index] ?? possible[index] ?? puzzle.cells[index].candidates[0], tries = state.tries[index] ?? [];
        return [{
          key: `${seed}:${index}`, good: !!next[index] && !tries.length, answer: `${next[index] ? "" : de ? "z. B. " : "e.g. "}${name(code)}`, flag: getCountryByCca3(code)?.flag,
          subject: cluesOf(index).map((clue) => clueLabel(clue, locale)).join(", "),
          ...(tries.length ? { picked: tries.map(name).join(", ") } : next[index] ? {} : { picked: de ? "nicht gelöst" : "not solved" }),
        }];
      }),
      ...(solved && !state.errors ? {} : { wrap: { title: solved ? (de ? "Raster gelöst!" : "Grid solved!") : de ? `${correct} von ${start.total} Feldern` : `${correct} of ${start.total} cells` } }),
    };
    schedule(() => setShowDock(true), solved ? 650 : 900);
  }

  /** Hands the finished board over once; also when the player leaves during the closing moment. */
  function report() {
    const result = pending.current;
    if (!result) return;
    pending.current = null;
    onFinish(result);
  }
  useCommitOnLeave(report);

  function select(index: number) {
    if (over) return;
    // Right away: phones open the keyboard only during the tap itself.
    flushSync(() => { setChosen(index); setMessage(null); setLatest(null); });
    inputRef.current?.focus({ preventScroll: true });
  }

  function submit(code: string) {
    const { current: state } = run, index = selected;
    if (index === null || state.over) return;
    const country = getCountryByCca3(code)!;
    if (state.tries[index]?.includes(code)) {
      haptic.tap();
      setMessage({ tone: "plain", text: de ? `${name(code)} hattest du hier schon.` : `You already tried ${name(code)} here.` });
      return;
    }
    const result = validateGridEntry(puzzle, COUNTRIES, Math.floor(index / 3), index % 3, code, used, new Set(Object.keys(answers).map(Number)));
    if (result === "deadEnd" || result === "duplicate") {
      haptic.tap();
      setMessage({ tone: "plain", text: result === "duplicate" ? (de ? `${name(code)} steht schon im Raster.` : `${name(code)} is already in the grid.`)
        : de ? `${name(code)} passt, fehlt dann aber einem anderen Feld. Nimm ein anderes Land.` : `${name(code)} fits, but another cell needs it. Pick a different country.` });
      return;
    }
    if (result === "mismatch") {
      const facts = cluesOf(index).filter((clue) => !matchesGridConstraint(country, clue)).map((clue) => clueFact(country, clue, locale));
      state.errors += 1; state.streak = 0;
      state.tries[index] = [...(state.tries[index] ?? []), code];
      sound.wrong(); haptic.error();
      setWrong((old) => ({ index, id: (old?.id ?? 0) + 1 }));
      schedule(() => setWrong(null), 500);
      setMessage({ tone: "bad", text: de ? `${name(code)} passt nicht: ${facts.join(", ")}.` : `${name(code)} does not fit: ${facts.join(", ")}.` });
      if (practice) return;
      const next = lives - 1, points = Math.max(0, score - 40);
      setLives(next); setScore(points);
      if (next <= 0) finish(answers, points, false);
      return;
    }
    const cell = puzzle.cells[index], next = { ...answers, [index]: code }, done = Object.keys(next).length === 9;
    const earned = practice ? 0 : CELL_POINTS[difficulty] + Math.max(0, 80 - cell.candidates.length * 4) + (state.tries[index] ? 0 : 30);
    const extra = done && !practice ? 250 + lives * 100 : 0, points = score + earned + extra;
    state.streak += 1; state.best = Math.max(state.best, state.streak);
    sound.correct(); haptic.success();
    setAnswers(next); setScore(points); setBonus(extra); setLatest(index); setChosen(null);
    setMessage({ tone: "good", text: de ? `${name(code)} passt.` : `${name(code)} fits.` });
    if (done) finish(next, points, true);
  }

  function newBoard() {
    run.current.started = Date.now();
    setChosen(null); setMessage(null); setAnswers({}); setSeed(seedFrom(newRunSeed()));
  }

  async function copyBoard() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage({ tone: "plain", text: de ? "Link kopiert. Wer ihn öffnet, bekommt dasselbe Raster." : "Link copied. Whoever opens it gets the same grid." });
    } catch {
      setMessage({ tone: "plain", text: de ? "Der Link ließ sich nicht kopieren. Teile die Adresse aus der Browserleiste." : "The link could not be copied. Share the address from your browser instead." });
    }
  }

  const untouched = solvedHere === 0 && lives === MAX_LIVES[difficulty] && !only;
  const open = 9 - filled;
  const hint = selected !== null
    ? (() => { const count = left(selected); return de ? `${count === 1 ? "Nur ein Land passt" : `${count} Länder passen`} zu beidem.` : `${count === 1 ? "Only one country matches" : `${count} countries match`} both.`; })()
    : de ? "Es muss zu seiner Zeile und zu seiner Spalte passen." : "It has to match its row and its column.";
  const searching = selected !== null;
  const actions = (
    <div className="flex gap-2">
      {untouched && <Button variant="ghost" size="sm" className="h-11 flex-1 bg-muted/60 lg:flex-none lg:px-4" onClick={newBoard}><Dices className="h-4.5 w-4.5" aria-hidden />{de ? "Neues Raster" : "New grid"}</Button>}
      <Button variant="ghost" size="sm" className="h-11 flex-1 bg-muted/60 lg:flex-none lg:px-4" onClick={copyBoard}><Copy className="h-4.5 w-4.5" aria-hidden />{de ? "Link kopieren" : "Copy link"}</Button>
    </div>
  );
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.grid.name")} onExit={() => { if (pending.current) report(); else onExit(); }} leave={over ? undefined : { done: solvedHere + MAX_LIVES[difficulty] - lives, total: 9, practice, challenge }}>
        {!practice && <LivesPill lives={lives} max={MAX_LIVES[difficulty]} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={filled / 9} />
      <div className="play-stage gap-y-3 max-lg:h-[calc(100dvh-3.6rem)] lg:!grid-cols-[minmax(0,1.32fr)_minmax(22rem,1fr)] lg:!gap-y-4 lg:my-auto lg:box-content lg:h-[min(38rem,calc(100dvh-8.5rem))] lg:!min-h-0 lg:grid-rows-[auto_minmax(0,1fr)]">
        <header className={cn("lg:col-start-2 lg:row-start-1", over && "max-lg:hidden")}>
          <h2 className={cn("text-balance font-display text-[24px] font-bold leading-none lg:block lg:text-[34px]", searching && "max-lg:hidden")}>{de ? "Ein Land für jedes Feld" : "One country for every cell"}</h2>
          {searching && <div key={wrong?.id ?? 0} className={cn("lg:hidden", wrong ? "animate-shake" : "prompt-in")}><FocusCard puzzle={puzzle} answers={answers} index={selected} /></div>}
          <p role="status" aria-live="polite" className={cn("mt-1.5 text-sm leading-snug lg:mt-2 lg:min-h-10 lg:text-base lg:leading-snug", !message || message.tone === "plain" ? "text-muted-foreground" : message.tone === "good" ? "font-semibold text-success" : "font-semibold text-danger")}>{message?.text ?? hint}</p>
        </header>

        <GridBoard
          puzzle={puzzle} answers={answers} examples={examples} left={left} selected={selected} latest={latest} wrong={wrong} over={over} onSelect={select}
          className={cn("flex-1 max-lg:max-h-[27.5rem] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-full lg:w-full", searching && "max-lg:hidden")}
        />

        <div className={cn("flex flex-col gap-3 lg:col-start-2 lg:row-start-2 lg:h-full lg:min-h-0", searching && "min-h-0 flex-1")}>
          {!over && searching && <CountrySearch used={used} onPick={submit} onClose={() => { setChosen(null); setMessage(null); }} inputRef={inputRef} />}
          {!over && <div className={cn(searching && "hidden lg:block")}>{actions}</div>}
          {showDock && (
            <AnswerDock good={phase === "solved"} title={phase === "solved" ? (de ? "Raster gelöst!" : "Grid solved!") : de ? "Keine Leben mehr" : "No lives left"} points={bonus || undefined} last onNext={report}>
              <p>{phase === "failed" ? <><span className="font-semibold text-foreground">{message?.text}</span> {de ? `In ${open === 1 ? "dem offenen Feld" : "den offenen Feldern"} steht jetzt eine mögliche Lösung.` : `The open ${open === 1 ? "cell now shows" : "cells now show"} a possible answer.`}</> : rarest(answers)}</p>
            </AnswerDock>
          )}
        </div>
      </div>
    </div>
  );

  /** The cell with the fewest possible answers, as a small trophy. */
  function rarest(done: Answers): string {
    const [index] = Object.keys(done).map(Number).sort((a, b) => puzzle.cells[a].candidates.length - puzzle.cells[b].candidates.length);
    const count = puzzle.cells[index]?.candidates.length ?? 0;
    return de ? `Dein seltenster Fund: ${name(done[index])}. ${count === 1 ? "Kein anderes Land passt dort." : `Nur ${count} Länder passen dort.`}` : `Your rarest find: ${name(done[index])}. ${count === 1 ? "No other country fits there." : `Only ${count} countries fit there.`}`;
  }
}
