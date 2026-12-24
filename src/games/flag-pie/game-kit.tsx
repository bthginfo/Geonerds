"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { PlayHandlers, PlayResult } from "@/components/game/game-shell";
import type { Country } from "@/lib/types";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles, TypeAnswer, type AnswerOption } from "@/components/game/answers";
import { preloadLocator } from "@/components/game/locator-globe";
import type { ReviewItem } from "@/components/game/review";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill, TimeBar, TimerPill } from "@/components/game/hud";
import { GameLoadState } from "@/games/load-state";
import { useT } from "@/i18n/I18nProvider";
import { scoreForAnswer } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { initialSession, recordVisualRound, visualResult } from "./session";

export type VisualPlayHandlers = PlayHandlers & { seed?: string; challenge?: boolean };

/** Finite, no-lives rounds. Practice points stay at zero; one result per run. */
export function useVisualSession({ total, hits, describe, timeLimitMs = 20000, ...handlers }: VisualPlayHandlers & {
  total: number;
  hits: readonly (string | undefined)[];
  /** The question for the list after the game. */
  describe: (index: number) => Omit<ReviewItem, "good" | "picked">;
  timeLimitMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const [stats, setStats] = useState(initialSession);
  const [answer, setAnswer] = useState<{ correct: boolean; earned: number; timedOut: boolean; picked?: string } | null>(null);
  const [timeLeft, setTimeLeft] = useState(timeLimitMs);
  const statsRef = useRef(stats);
  const reviewRef = useRef<ReviewItem[]>([]);
  const recordedRef = useRef(false);
  const finishedRef = useRef(false);
  const startRef = useRef(Date.now());
  const roundStartRef = useRef(Date.now());
  const describeRef = useRef(describe);
  useEffect(() => { describeRef.current = describe; });
  useEffect(preloadLocator, []);

  const commit = useCallback((correct: boolean, points?: number, picked?: string, timedOut = false) => {
    if (recordedRef.current || finishedRef.current || total === 0) return;
    recordedRef.current = true;
    const earned = handlers.practice || !correct ? 0 : points ?? Math.max(0, scoreForAnswer({
      correct,
      difficulty: handlers.difficulty,
      timed: handlers.timed,
      timeMs: Date.now() - roundStartRef.current,
      timeLimitMs,
    }));
    const next = recordVisualRound(statsRef.current, index, total, correct, earned, hits[index]);
    statsRef.current = next;
    reviewRef.current.push({ ...describeRef.current(index), good: correct, picked: correct ? undefined : picked });
    setStats(next);
    setAnswer({ correct, earned, timedOut, picked });
    if (correct) { sound.correct(); haptic.success(); }
    else { sound.wrong(); haptic.error(); }
  }, [handlers.practice, handlers.difficulty, handlers.timed, hits, index, total, timeLimitMs]);

  useEffect(() => {
    if (!handlers.timed || answer || total === 0) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, timeLimitMs - (Date.now() - roundStartRef.current));
      setTimeLeft(remaining);
      if (remaining === 0) commit(false, 0, undefined, true);
    }, 100);
    return () => clearInterval(timer);
  }, [handlers.timed, answer, commit, total, timeLimitMs]);

  /** Ends the run with what has been answered so far. */
  function finish(wrap?: PlayResult["wrap"]) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    handlers.onFinish({ ...visualResult(statsRef.current, statsRef.current.marks.length || total, Date.now() - startRef.current, handlers.mode), review: reviewRef.current, wrap });
  }

  function next() {
    if (!recordedRef.current || finishedRef.current) return;
    if (index + 1 >= total) { finish(); return; }
    recordedRef.current = false;
    roundStartRef.current = Date.now();
    setIndex(index + 1);
    setAnswer(null);
    setTimeLeft(timeLimitMs);
  }

  return { index, stats, answer, timeLeft, timeLimitMs, commit, next, finish, total };
}

export type VisualSessionUI = ReturnType<typeof useVisualSession>;

/** Header of a visual game; `keep` allows leaving early with the points so far. */
export function VisualGameFrame({ gameId, session, handlers, keep = true, onExit, children }: {
  gameId: string;
  session: VisualSessionUI;
  handlers: VisualPlayHandlers;
  keep?: boolean;
  /** Replaces leaving, e.g. once a run is over and only its result is missing. */
  onExit?: () => void;
  children: ReactNode;
}) {
  const { t } = useT();
  const done = session.index + Number(Boolean(session.answer));
  if (session.total === 0) return <GameLoadState onExit={handlers.onExit} empty />;
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t(`games.${gameId}.name`)} onExit={onExit ?? handlers.onExit}
        leave={onExit ? undefined : { done, total: session.total, practice: handlers.practice, challenge: handlers.challenge, onFinish: keep ? () => session.finish() : undefined }}
      >
        <RoundPill current={session.index + 1} total={session.total} />
        {!handlers.practice && <StreakPill value={session.stats.streak} />}
        {handlers.timed && <TimerPill ms={session.timeLeft} danger={session.timeLeft < 5000} />}
        {!handlers.practice && <ScorePill value={session.stats.score} />}
      </GameTopBar>
      {handlers.timed ? <TimeBar left={session.timeLeft} limit={session.timeLimitMs} paused={Boolean(session.answer)} /> : <ProgressBar value={done / Math.max(1, session.total)} />}
      {children}
    </div>
  );
}

/** Question and picture on one side, answers on the other; stacked on a phone. */
export function VisualStage({ question, picture, below, children, className }: {
  question: string;
  /** One element that fills a box of any size (see .play-picture). */
  picture: ReactNode;
  /** Controls that belong to the picture. */
  below?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("play-stage", className)}>
      <div className="flex min-h-0 flex-1 flex-col">
        <h2 className="text-balance pb-2 pt-1 text-center font-display text-[22px] font-bold leading-tight sm:text-2xl lg:pb-4 lg:text-3xl">{question}</h2>
        <div className="play-picture prompt-in">{picture}</div>
        {below && <div className="pt-3">{below}</div>}
      </div>
      <div className="flex min-w-0 flex-col gap-3 pt-3 lg:pt-0">{children}</div>
    </div>
  );
}

interface AnswerPanelProps {
  mode: "choice" | "type";
  options: AnswerOption[];
  correctId: string;
  accepted: string[];
  answered: boolean;
  /** `picked` is the chosen option's id, or the typed text. */
  onAnswer: (correct: boolean, picked?: string) => void;
  placeholderKey?: string;
  /** See AnswerTiles. */
  trim?: boolean;
  /** Tiles wait, e.g. until something has been uncovered. */
  waiting?: boolean;
}

export function AnswerPanel(props: AnswerPanelProps) {
  return <AnswerPanelRound key={props.correctId} {...props} />;
}

function AnswerPanelRound({ mode, options, correctId, accepted, answered, onAnswer, placeholderKey, trim, waiting = false }: AnswerPanelProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const [good, setGood] = useState(false);
  const locked = useRef(false);
  function answer(correct: boolean, value: string) {
    if (answered || locked.current) return;
    locked.current = true;
    setPicked(value);
    setGood(correct);
    onAnswer(correct, value);
  }
  if (mode === "choice") return <AnswerTiles options={options} correctId={correctId} picked={picked} answered={answered} disabled={waiting} trim={trim} onPick={(id) => answer(id === correctId, id)} />;
  return <TypeAnswer accepted={accepted} result={answered ? (good ? "good" : "bad") : null} onAnswer={answer} placeholderKey={placeholderKey} />;
}

/** The answer bar for a visual session. */
export function RoundFeedback({ session, answerLabel, flag, picked, place, onNext, practice = false, children }: {
  session: VisualSessionUI;
  answerLabel: string;
  flag?: string;
  picked?: { label: string; flag?: string };
  place?: Pick<Country, "ccn3" | "latlng"> | null;
  onNext?: () => void;
  practice?: boolean;
  children?: ReactNode;
}) {
  const { t } = useT();
  if (!session.answer) return null;
  const { correct, earned, timedOut } = session.answer;
  return (
    <AnswerDock
      key={session.index}
      good={correct} title={timedOut ? t("common.timeUp") : undefined}
      answer={answerLabel} flag={flag} picked={picked} place={place}
      points={earned} streak={practice ? 0 : session.stats.streak}
      last={session.index + 1 >= session.total}
      onNext={onNext ?? session.next}
    >
      {children}
    </AnswerDock>
  );
}
