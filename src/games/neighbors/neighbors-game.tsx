"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles, TypeAnswer } from "@/components/game/answers";
import { usePracticeRounds } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill, TimerPill } from "@/components/game/hud";
import { preloadLocator } from "@/components/game/locator-globe";
import type { ReviewItem } from "@/components/game/review";
import { countryName } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { GameLoadState } from "@/games/load-state";
import { useT } from "@/i18n/I18nProvider";
import { randomFact } from "@/lib/facts";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ClueBoard, useBoardKeys, useOutline } from "./board";
import { clueName, clueText, openingCount, whoRounds, worth, type ClueId } from "./rounds";

/** Thinking time per country. The clock rests while the answer is shown. */
const PER_ROUND_MS = 15000;
const NONE: ReadonlySet<ClueId> = new Set();

interface Answer { correct: boolean; picked: Country | null; typed?: string; earned: number; fact: string }

export function NeighborsGame({ difficulty, mode, roundCount, timed, scope, practice, seed, recent, challenge = false, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const dealt = useMemo(() => whoRounds({ difficulty, count: roundCount, scope, seed, recent, challenge }), [difficulty, roundCount, scope, seed, recent, challenge]);
  const rounds = usePracticeRounds(dealt, (round) => round.answer.cca3);
  const total = rounds.length, budget = total * PER_ROUND_MS;

  const [idx, setIdx] = useState(0);
  const [bought, setBought] = useState<ClueId[]>([]);
  // The free clues turn over in front of the player.
  const [started, setStarted] = useState(false);
  const [said, setSaid] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(budget);

  const run = useRef({ startedAt: Date.now(), roundAt: Date.now(), used: 0, score: 0, streak: 0, best: 0, review: [] as ReviewItem[], hits: [] as string[], locked: false, finished: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const round = rounds[idx];
  const solved = answer !== null;
  const opening = openingCount(challenge);
  const open = useMemo<ReadonlySet<ClueId>>(() => (round && started ? new Set([...round.clues.slice(0, opening), ...bought]) : NONE), [round, started, opening, bought]);
  const now = worth(bought, difficulty, challenge);
  const outline = useOutline(round?.answer.cca3 ?? "");

  useEffect(preloadLocator, []);
  useBoardKeys(!solved);

  useEffect(() => {
    run.current.locked = false;
    run.current.roundAt = Date.now();
    if (!document.querySelector('[role="dialog"]') && !(document.activeElement instanceof HTMLInputElement)) heading.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setStarted(true), 260);
    return () => clearTimeout(timer);
  }, [idx]);

  function finish(played = run.current.review.length) {
    const state = run.current;
    if (state.finished) return;
    state.finished = true;
    onFinish({
      score: state.score, correct: state.review.filter((item) => item.good).length, total: played || total, bestStreak: state.best,
      durationMs: Date.now() - state.startedAt, mode, countryHits: state.hits, marks: state.review.map((item) => item.good), review: state.review,
    });
  }
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });

  useEffect(() => {
    if (!timed || solved) return;
    const id = setInterval(() => {
      const left = Math.max(0, budget - run.current.used - (Date.now() - run.current.roundAt));
      setTimeLeft(left);
      // Countries the clock did not allow count as open ones.
      if (left === 0) { clearInterval(id); run.current.locked = true; finishRef.current(total); }
    }, 200);
    return () => clearInterval(id);
  }, [timed, solved, idx, budget, total]);

  if (!round) return <GameLoadState onExit={onExit} empty />;

  // In a duel both sides uncover in the same order, otherwise the player chooses.
  const next = challenge ? round.clues.slice(opening).find((clue) => !bought.includes(clue)) : undefined;
  const prices: Partial<Record<ClueId, number>> = {};
  if (started && !solved) for (const clue of round.clues) if (!open.has(clue) && (!challenge || clue === next)) prices[clue] = practice ? 0 : now - worth([...bought, clue], difficulty, challenge);

  function buy(clue: ClueId) {
    if (run.current.locked || prices[clue] === undefined) return;
    sound.tick();
    haptic.tap();
    setBought((old) => (old.includes(clue) ? old : [...old, clue]));
    setSaid(`${clueName(clue, round.answer, locale, true)}: ${clueText(clue, round.answer, locale)}`);
  }

  function commit(correct: boolean, picked: Country | null, typed?: string) {
    const state = run.current;
    if (state.locked || state.finished) return;
    state.locked = true;
    state.used += Date.now() - state.roundAt;
    const earned = correct && !practice ? now : 0;
    state.score += earned;
    state.streak = correct ? state.streak + 1 : 0;
    state.best = Math.max(state.best, state.streak);
    state.review.push({ key: round.answer.cca3, good: correct, answer: countryName(round.answer, locale), flag: round.answer.flag, picked: correct ? undefined : picked ? countryName(picked, locale) : typed });
    if (correct) { state.hits.push(round.answer.cca3); sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    setScore(state.score);
    setStreak(state.streak);
    setStarted(true);
    setAnswer({ correct, picked, typed, earned, fact: randomFact(round.answer, locale, Math.random, countryName(round.answer, locale)) });
  }

  function advance() {
    if (!answer || run.current.finished) return;
    if (idx + 1 >= total) { finish(); return; }
    setAnswer(null);
    setBought([]);
    setStarted(false);
    setSaid("");
    setIdx(idx + 1);
  }

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.neighbors.name")} onExit={onExit} leave={{ done: idx + Number(solved), total, practice, challenge, onFinish: () => finish() }}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 10000} />}
        <RoundPill current={idx + 1} total={total} />
      </GameTopBar>
      <ProgressBar value={(idx + Number(solved)) / total} />

      <div className="play-stage">
        <div className={cn("flex min-h-0 flex-col", mode === "type" && !solved ? "max-lg:mb-3" : "flex-1")}>
          <div className="flex min-h-10 items-center justify-between gap-3 pb-2 lg:pb-4">
            <h2 ref={heading} tabIndex={-1} className="text-balance font-display text-[22px] font-bold leading-tight outline-none sm:text-2xl lg:text-3xl">{t("neighbors.promptClues")}</h2>
            {!practice && !solved && (
              <p className="flex shrink-0 items-baseline gap-1 font-display font-bold text-primary">
                <span key={now} className="tile-pop text-[28px] leading-none tabular-nums lg:text-4xl">{now}</span>
                <span className="text-sm lg:text-lg">{de ? "Punkte" : "points"}</span>
              </p>
            )}
          </div>
          <div className={cn("play-picture", mode === "type" && !solved && "max-lg:!h-[38dvh] max-lg:!flex-none")}>
            <ClueBoard key={round.answer.cca3} country={round.answer} open={open} prices={prices} solved={solved} outline={outline} locale={locale} onOpen={buy} />
          </div>
          <p role="status" aria-live="polite" className="sr-only">{said}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-3 pt-3 lg:pt-0">
          {mode === "choice" ? (
            <AnswerTiles
              key={round.answer.cca3} trim className={answer?.correct ? "max-lg:grid-cols-1" : undefined} correctId={round.answer.cca3} picked={answer?.picked?.cca3 ?? null} answered={solved}
              options={round.options.map((country) => ({ id: country.cca3, label: countryName(country, locale), flag: country.flag }))}
              onPick={(id) => commit(id === round.answer.cca3, round.options.find((country) => country.cca3 === id) ?? null)}
            />
          ) : (
            <TypeAnswer key={round.answer.cca3} accepted={countryAccepted(round.answer)} result={answer ? (answer.correct ? "good" : "bad") : null} onAnswer={(correct, typed) => commit(correct, null, typed)} />
          )}
          {answer && (
            <AnswerDock
              key={`dock-${round.answer.cca3}`} good={answer.correct} answer={countryName(round.answer, locale)} flag={round.answer.flag}
              picked={answer.picked ? { label: countryName(answer.picked, locale), flag: answer.picked.flag } : answer.typed ? { label: answer.typed } : undefined}
              place={round.answer} points={answer.earned} streak={practice ? 0 : streak} last={idx + 1 >= total} onNext={advance}
            >
              {answer.fact && <p className="flex items-start gap-1.5"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden /><span className="line-clamp-2 lg:line-clamp-none"><span className="sr-only">{t("fact.learned")} </span>{answer.fact}</span></p>}
            </AnswerDock>
          )}
        </div>
      </div>
    </div>
  );
}
