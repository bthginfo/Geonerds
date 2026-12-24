"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { KeyHint, tileClass, useNumberKeys } from "@/components/game/answers";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, LivesPill, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { COUNTRIES, countryName, poolForDifficulty } from "@/data/countries";
import { GameLoadState } from "@/games/load-state";
import { BoxFlag } from "@/games/jigsaw/box-flag";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ChainView, RELATION_ICON, type ChainStation, type ChainStep } from "./chain-view";
import { linkFact, linkSubject, mismatchFact, questionText } from "./facts";
import { buildConnectionPuzzle, connectionKey } from "./generator";

const LIVES = 3;
const BONUS = { easy: 0, medium: 30, hard: 60 };
const TRY_MS = 750;

export function ConnectionsGame({ difficulty, practice, seed, recent, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const name = (country: Country) => countryName(country, locale);
  const only = useGameInfo()?.only;

  const [base] = useState(() => seed ?? newRunSeed());
  const puzzle = useMemo(() => {
    const seen = new Set(recent?.seen);
    // Well-known countries first; only if they do not form a chain, all of them.
    return buildConnectionPuzzle(poolForDifficulty(difficulty), difficulty, createSeededRandom(`${base}:chain`), seen)
      ?? buildConnectionPuzzle(COUNTRIES, difficulty, createSeededRandom(`${base}:chain`), seen);
  }, [difficulty, base, recent]);
  // Practising mistakes replays the same chain; the links that held are already in place.
  const todo = useMemo(() => puzzle?.steps.flatMap((step, index) => (!only || only.has(connectionKey(step)) ? [index] : [])) ?? [], [puzzle, only]);

  const [at, setAt] = useState(0);
  const [solved, setSolved] = useState<ReadonlySet<number>>(() => new Set(puzzle?.steps.map((_, index) => index).filter((index) => !todo.includes(index))));
  const [answered, setAnswered] = useState<"good" | "lost" | null>(null);
  const [wrong, setWrong] = useState<readonly Country[]>([]);
  const [trying, setTrying] = useState<Country | null>(null);
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [earned, setEarned] = useState(0);
  const { schedule, clearTimers } = useGameTimeouts();
  const run = useRef({ started: Date.now(), score: 0, best: 0, streak: 0, lives: LIVES, correct: 0, finished: false, locked: false, wrong: [] as Country[], hits: [] as string[], review: [] as ReviewItem[] });
  useEffect(() => { run.current.locked = false; run.current.wrong = []; }, [at]);

  const step = puzzle?.steps[todo[at]];

  function finish() {
    if (run.current.finished) return;
    run.current.finished = true;
    clearTimers();
    const { score: points, best, correct, hits, review, started } = run.current;
    onFinish({
      score: points, correct, total: Math.max(1, todo.length), bestStreak: best, durationMs: Date.now() - started,
      mode: "connections", countryHits: hits, review, marks: review.map((item) => item.good),
    });
  }

  function settle(good: boolean) {
    if (!step) return;
    run.current.locked = true;
    run.current.review.push({
      key: connectionKey(step), good: good && !run.current.wrong.length, answer: name(step.answer), flag: step.answer.flag, subject: linkSubject(step, locale),
      picked: run.current.wrong.length ? run.current.wrong.map(name).join(", ") : undefined,
    });
    setTrying(null);
    setAnswered(good ? "good" : "lost");
  }

  function choose(country: Country | undefined) {
    const { current: state } = run;
    if (!step || !country || state.finished || state.locked || state.wrong.includes(country)) return;
    if (country !== step.answer) {
      state.wrong.push(country);
      state.streak = 0;
      setStreak(0);
      setWrong([...state.wrong]);
      setTrying(country);
      sound.wrong(); haptic.error();
      schedule(() => setTrying((old) => (old === country ? null : old)), TRY_MS);
      if (practice) return;
      state.lives -= 1;
      setLives(state.lives);
      if (state.lives <= 0) { state.locked = true; schedule(() => settle(false), TRY_MS); }
      return;
    }
    state.streak += 1; state.correct += 1;
    state.best = Math.max(state.best, state.streak);
    const points = practice ? 0 : 120 + state.streak * 20 + BONUS[difficulty];
    state.score += points;
    state.hits.push(country.cca3);
    setEarned(points); setScore(state.score); setStreak(state.streak);
    setSolved((old) => new Set(old).add(todo[at]));
    sound.correct(); haptic.success();
    settle(true);
  }

  function next() {
    if (!answered || run.current.finished) return;
    if (answered === "lost" || at + 1 >= todo.length) { finish(); return; }
    setAnswered(null); setWrong([]); setTrying(null);
    setAt(at + 1);
  }

  useNumberKeys((index) => choose(step?.candidates[index]), !answered);

  if (!puzzle || !step) return <GameLoadState onExit={onExit} empty />;

  const Icon = RELATION_ICON[step.relation];
  const stations: ChainStation[] = [puzzle.start, ...puzzle.steps.map((entry) => entry.answer)].map((country, index) => {
    const own = index - 1, known = own < 0 || solved.has(own), now = own === todo[at];
    return { country: known || (now && answered) ? country : null, name: name(country), state: known ? "known" : now ? (answered ? "lost" : "now") : "later" };
  });
  const links: ChainStep[] = puzzle.steps.map(({ relation }, index) => ({ relation, state: solved.has(index) ? "done" : index === todo[at] ? (answered ? "lost" : "now") : "later" }));
  const miss = wrong.at(-1);
  const odd = step.candidates.length % 2 === 1;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.connections.name")} onExit={onExit} leave={{ done: at + Number(answered !== null), total: todo.length, practice, challenge, onFinish: finish }}>
        <RoundPill current={at + 1} total={todo.length} />
        {!practice && <LivesPill lives={lives} max={LIVES} />}
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={(at + Number(answered !== null)) / todo.length} />

      <div className="play-stage">
        <div className="play-picture">
          <ChainView stations={stations} links={links} trying={trying} label={`${t("connections.chainLabel")}: ${stations.map((station) => (station.country ? station.name : "?")).join(", ")}`} />
        </div>

        <div className="grid shrink-0 gap-3 pt-3 max-lg:[&>*]:min-w-0 lg:gap-5 lg:pt-0">
          <div key={at} className="prompt-in flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground lg:h-14 lg:w-14"><Icon className="h-6 w-6 lg:h-7 lg:w-7" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-balance font-display text-[23px] font-bold leading-[1.05] lg:text-3xl">{questionText(step, locale)}</h2>
              {/* What is wrong with the last pick takes the place of the hint, so nothing moves. */}
              <div role="status" className="mt-1 flex min-h-9 items-center lg:mt-2">
                {miss && !answered
                  ? <p key={miss.cca3} className="dock-in text-[13px] font-semibold leading-snug text-danger lg:text-sm">{mismatchFact(miss, step.relation, locale)}</p>
                  : <div className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground lg:text-base">{de ? "Anschluss an" : "Connects to"}<span className="flex items-center gap-1.5 font-bold text-foreground"><BoxFlag code={step.anchor.flag} width={24} height={18} className="rounded-[3px]" />{name(step.anchor)}</span></div>}
              </div>
            </div>
          </div>

          {/* As high as the result on a phone: the chain keeps its place when that comes up. */}
          <div className="grid max-lg:min-h-[13.2rem] max-lg:[&>*]:[grid-area:1/1] lg:gap-4">
            <div role="group" aria-label={de ? "Antworten" : "Answers"} className={cn("grid auto-rows-fr grid-cols-2 gap-2 lg:grid-cols-1", step.candidates.length === 3 && "grid-cols-1", answered && "max-lg:invisible")}>
              {step.candidates.map((candidate, index) => {
                const out = wrong.includes(candidate), right = answered === "good" && candidate === step.answer;
                return (
                  <button
                    key={candidate.cca3} type="button" disabled={answered !== null || out} onClick={() => choose(candidate)}
                    className={cn(tileClass(right ? "right" : out ? (trying === candidate ? "wrong" : "rest") : answered ? "rest" : "open"), odd && step.candidates.length > 3 && index === step.candidates.length - 1 && "max-lg:col-span-2 max-lg:justify-self-center max-lg:w-[calc(50%-4px)]", step.candidates.length > 4 && "lg:min-h-12 lg:py-1.5")}
                  >
                    <KeyHint index={index} plain={right || (out && trying === candidate)} />
                    <BoxFlag code={candidate.flag} width={40} height={30} />
                    <span className={cn("min-w-0 flex-1 hyphens-auto break-words", out && trying !== candidate && "line-through")}>{name(candidate)}</span>
                  </button>
                );
              })}
            </div>
            {/* A tall result covers the question on a phone instead of pushing the chain; on a wide screen its place is kept free. */}
            <div className="max-lg:flex max-lg:h-0 max-lg:flex-col max-lg:justify-end max-lg:self-end lg:min-h-[14.6rem]">{answered && (
              <AnswerDock
                key={at} className="max-lg:shrink-0" good={answered === "good"} title={answered === "lost" ? (de ? "Keine Leben mehr" : "Out of lives") : undefined}
                answer={name(step.answer)} flag={step.answer.flag} place={step.answer} points={answered === "good" ? earned : undefined} streak={streak} last={answered === "lost" || at + 1 >= todo.length} onNext={next}
              >
                <p>{linkFact(step, locale)}</p>
              </AnswerDock>
            )}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
