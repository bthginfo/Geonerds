"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import type { AnswerMode, Country, Difficulty, GameId } from "@/lib/types";
import type { PlayResult } from "@/components/game/game-shell";
import { useT } from "@/i18n/I18nProvider";
import { GameLoadState } from "@/games/load-state";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { GameTopBar, ScorePill, StreakPill, RoundPill, TimerPill, LivesPill, ProgressBar, TimeBar } from "@/components/game/hud";
import { AnswerTiles, TypeAnswer, type AnswerOption } from "@/components/game/answers";
import { AnswerDock } from "@/components/game/answer-dock";
import { preloadLocator } from "@/components/game/locator-globe";
import { useGameInfo } from "@/components/game/game-help";
import type { ReviewItem } from "@/components/game/review";
import { scoreForAnswer } from "@/lib/scoring";
import { randomFact } from "@/lib/facts";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const TIME_LIMIT_MS = 10000;
const MAX_LIVES = 3;

export type QuizOption = AnswerOption;

export interface QuizRound {
  key: string;
  /** Asked above the picture, in quizzes whose questions differ. */
  question?: string;
  prompt: React.ReactNode;
  /** Optional prompt shown once answered (e.g. the silhouette in its flag). */
  revealPrompt?: React.ReactNode;
  /** The prompt is one picture that shrinks or grows with the screen. */
  picture?: boolean;
  options: QuizOption[];
  correctId: string;
  accepted: string[];
  answerLabel: string;
  /** Flag next to the right answer; the fact country's flag when omitted. */
  answerFlag?: string;
  /** What was asked, for the list after the game ("France" when the answer is Paris). */
  subject?: string;
  /** Country for the small globe, the fact and the collection. */
  factCountry?: Country;
  /** [lat, lng] for the map of the run, when the answer is not a country. */
  at?: [number, number];
}

export function QuizGame({
  gameId,
  rounds: allRounds,
  mode,
  difficulty,
  question,
  timed = false,
  practice = false,
  challenge = false,
  onFinish,
  onExit,
  typePlaceholderKey = "type.placeholder",
}: {
  gameId: GameId;
  rounds: QuizRound[];
  mode: AnswerMode;
  difficulty: Difficulty;
  /** One short question above every picture, unless a round brings its own. */
  question?: string;
  timed?: boolean;
  practice?: boolean;
  challenge?: boolean;
  onFinish: (r: PlayResult) => void;
  onExit: () => void;
  typePlaceholderKey?: string;
}) {
  const { t, locale } = useT();
  // Practising mistakes replays the same run with only those questions.
  const only = useGameInfo()?.only;
  const rounds = useMemo(() => (only ? allRounds.filter((round) => only.has(round.key)) : allRounds), [allRounds, only]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answer, setAnswer] = useState<{ correct: boolean; picked: string | null; typed?: string; earned: number; timedOut: boolean; fact: string | null } | null>(null);
  const [lives, setLives] = useState(MAX_LIVES);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT_MS);
  const answered = answer !== null;
  const total = rounds.length;

  const startRef = useRef(Date.now());
  const qStartRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const bestRef = useRef(0);
  const streakRef = useRef(0);
  const livesRef = useRef(MAX_LIVES);
  const gameOverRef = useRef(false);
  const finishedRef = useRef(false);
  const answerLockRef = useRef(false);
  const reviewRef = useRef<ReviewItem[]>([]);
  const hitsRef = useRef<string[]>([]);

  const round = rounds[idx];

  useEffect(preloadLocator, []);

  function doFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const review = reviewRef.current;
    onFinish({
      score: scoreRef.current,
      correct: review.filter((item) => item.good).length,
      // Questions actually answered: running out of lives ends a run early.
      total: review.length || total,
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode,
      marks: review.map((item) => item.good),
      countryHits: hitsRef.current,
      review,
    });
  }

  // Per-question countdown (timed mode only). Running out of time costs a life.
  useEffect(() => {
    if (!timed || answered || gameOverRef.current) return;
    qStartRef.current = Date.now();
    setTimeLeft(TIME_LIMIT_MS);
    const id = setInterval(() => {
      const left = TIME_LIMIT_MS - (Date.now() - qStartRef.current);
      if (left <= 0) {
        clearInterval(id);
        setTimeLeft(0);
        commit(false, null, { timedOut: true });
      } else {
        setTimeLeft(left);
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, idx, answered]);

  function commit(correct: boolean, picked: string | null, { typed, timedOut = false }: { typed?: string; timedOut?: boolean } = {}) {
    if (answerLockRef.current || !round || finishedRef.current) return;
    answerLockRef.current = true;
    const earned = scoreForAnswer({ correct, difficulty, timed, timeMs: Date.now() - qStartRef.current, timeLimitMs: TIME_LIMIT_MS });
    const before = scoreRef.current;
    scoreRef.current = Math.max(0, before + earned);
    setScore(scoreRef.current);
    streakRef.current = correct ? streakRef.current + 1 : 0;
    bestRef.current = Math.max(bestRef.current, streakRef.current);
    setStreak(streakRef.current);
    const option = round.options.find((entry) => entry.id === picked);
    reviewRef.current.push({
      key: round.key, good: correct, answer: round.answerLabel, subject: round.subject,
      flag: round.answerFlag ?? round.factCountry?.flag,
      at: round.at,
      picked: correct ? undefined : option?.label ?? typed,
    });
    if (correct) {
      // Record the country for the collection (factCountry, or correctId when it's a cca3).
      const cca3 = round.factCountry?.cca3 ?? (/^[A-Z]{3}$/.test(round.correctId) ? round.correctId : undefined);
      if (cca3) hitsRef.current.push(cca3);
      sound.correct();
      haptic.success();
    } else {
      sound.wrong();
      haptic.error();
      // Fair challenges always play the same full set.
      if (!practice && !challenge) {
        livesRef.current = Math.max(0, livesRef.current - 1);
        setLives(livesRef.current);
        if (livesRef.current <= 0) gameOverRef.current = true;
      }
    }
    setAnswer({
      correct, picked, typed, timedOut,
      // What really changed: "-50" at zero points never happened. Practice has no score.
      earned: practice ? 0 : scoreRef.current - before,
      fact: round.factCountry ? randomFact(round.factCountry, locale, Math.random, round.answerLabel) : null,
    });
  }

  function next() {
    if (!answerLockRef.current || !answered) return;
    if (gameOverRef.current || idx + 1 >= total) { doFinish(); return; }
    answerLockRef.current = false;
    qStartRef.current = Date.now();
    setIdx(idx + 1);
    setAnswer(null);
  }

  if (!round) return <GameLoadState onExit={onExit} empty />;

  const pickedOption = answer?.picked ? round.options.find((option) => option.id === answer.picked) : undefined;
  const over = gameOverRef.current;
  const heading = round.question ?? question;
  const policy = gameId === "flags" ? getFlagPolicyNote(round.factCountry?.flag, locale) : null;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t(`games.${gameId}.name`)} onExit={onExit}
        leave={{ done: idx + Number(answered), total, practice, challenge, onFinish: doFinish }}
      >
        {!practice && <StreakPill value={streak} />}
        {!practice && !challenge && <LivesPill lives={lives} max={MAX_LIVES} />}
        {!practice && <ScorePill value={score} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 3500} />}
        <RoundPill current={idx + 1} total={total} />
      </GameTopBar>
      {timed ? <TimeBar left={timeLeft} limit={TIME_LIMIT_MS} paused={answered} /> : <ProgressBar value={(idx + Number(answered)) / total} />}

      <div className="play-stage">
        <div className={cn("flex min-h-0 flex-col", mode === "type" ? "max-lg:mb-4" : "flex-1")}>
          {heading && <h2 className="text-balance pb-2 pt-1 text-center font-display text-[22px] font-bold leading-tight sm:text-2xl lg:pb-5 lg:text-3xl">{heading}</h2>}
          <div
            key={round.key}
            className={cn("prompt-in", round.picture ? "play-picture" : "flex flex-1 items-center justify-center py-4", mode === "type" && round.picture && "max-lg:h-[34dvh] max-lg:flex-none")}
          >
            {answered && round.revealPrompt ? round.revealPrompt : round.prompt}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 pt-3 lg:pt-0">
          {mode === "choice" ? (
            <AnswerTiles key={round.key} options={round.options} correctId={round.correctId} picked={answer?.picked ?? null} answered={answered} onPick={(id) => commit(id === round.correctId, id)} />
          ) : (
            <TypeAnswer key={round.key} accepted={round.accepted} result={answer ? (answer.correct ? "good" : "bad") : null} onAnswer={(correct, typed) => commit(correct, null, { typed })} placeholderKey={typePlaceholderKey} />
          )}
          {answer && (
            <AnswerDock
              key={`dock-${round.key}`}
              good={answer.correct}
              title={answer.timedOut ? t("common.timeUp") : undefined}
              answer={round.answerLabel}
              flag={round.answerFlag ?? round.factCountry?.flag}
              picked={pickedOption ? { label: pickedOption.label, flag: pickedOption.flag } : answer.typed ? { label: answer.typed } : undefined}
              place={round.factCountry}
              points={answer.earned}
              streak={practice ? 0 : streak}
              last={over || idx + 1 >= total}
              onNext={next}
            >
              {over && <p className="font-semibold text-foreground">{t("common.gameOver")}</p>}
              {answer.fact && !over && <p className="flex items-start gap-1.5"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden /><span><span className="sr-only">{t("fact.learned")} </span>{answer.fact}</span></p>}
              {policy && <p>{policy}</p>}
            </AnswerDock>
          )}
        </div>
      </div>
    </div>
  );
}
