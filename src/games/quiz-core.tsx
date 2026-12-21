"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, X, ArrowRight, CornerDownLeft, Lightbulb } from "lucide-react";
import type { AnswerMode, Country, Difficulty, GameId } from "@/lib/types";
import type { PlayResult } from "@/components/game/game-shell";
import { useT } from "@/i18n/I18nProvider";
import { GameLoadState } from "@/games/load-state";
import { FinishEarly } from "@/games/finish-early";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { GameTopBar, ScorePill, StreakPill, RoundPill, TimerPill, LivesPill, ProgressBar } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { scoreForAnswer } from "@/lib/scoring";
import { matchAnswer } from "@/lib/fuzzy";
import { randomFact } from "@/lib/facts";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const TIME_LIMIT_MS = 10000;
const MAX_LIVES = 3;

export interface QuizOption {
  id: string;
  label: string;
}

export interface QuizRound {
  key: string;
  prompt: React.ReactNode;
  /** Optional prompt shown once answered (e.g. the full flag with text restored). */
  revealPrompt?: React.ReactNode;
  options: QuizOption[];
  correctId: string;
  accepted: string[];
  answerLabel: string;
  /** Country to surface a learn-as-you-play fact about on a correct answer. */
  factCountry?: Country;
}

export function QuizGame({
  gameId,
  rounds,
  mode,
  difficulty,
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
  timed?: boolean;
  practice?: boolean;
  challenge?: boolean;
  onFinish: (r: PlayResult) => void;
  onExit: () => void;
  typePlaceholderKey?: string;
}) {
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [lastCorrect, setLastCorrect] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [gain, setGain] = useState<number | null>(null);
  const [fact, setFact] = useState<string | null>(null);
  const [lives, setLives] = useState(MAX_LIVES);
  const [timedOut, setTimedOut] = useState(false);

  const isBoard = gameId === "daily" || gameId === "weekly";
  const total = rounds.length;
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT_MS);

  const startRef = useRef(Date.now());
  const qStartRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const bestRef = useRef(0);
  const livesRef = useRef(MAX_LIVES);
  const gameOverRef = useRef(false);
  const finishedRef = useRef(false);
  const answerLockRef = useRef(false);
  const advanceLockRef = useRef(false);
  const marksRef = useRef<boolean[]>([]);
  const hitsRef = useRef<string[]>([]);
  const spellingRetryRef = useRef(false);

  const round = rounds[idx];
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    advanceLockRef.current = false;
    // A mobile keyboard must not hide the question before the player sees it.
    if (mode === "type" && window.matchMedia("(pointer: fine)").matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [idx, mode]);

  useEffect(() => {
    if (!answered) return;
    nextRef.current?.focus({ preventScroll: true });
    const feedback = feedbackRef.current;
    if (!feedback) return;
    const bounds = feedback.getBoundingClientRect();
    if (bounds.bottom > window.innerHeight || bounds.top < 0) {
      feedback.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "instant" : "smooth" });
    }
  }, [answered, reducedMotion]);

  // Desktop shortcut: number keys 1–9 pick the matching choice.
  useEffect(() => {
    if (mode !== "choice" || answered || !round) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      const index = Number(event.key) - 1;
      const option = Number.isInteger(index) && index >= 0 ? round.options[index] : undefined;
      if (!option) return;
      event.preventDefault();
      pickOption(option.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function doFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    // Denominator = questions actually answered (a game over via lives ends the
    // run early, so reporting the full planned count would be misleading).
    const answered = marksRef.current.length;
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      total: answered > 0 ? answered : total,
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode,
      marks: marksRef.current,
      countryHits: hitsRef.current,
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
        commit(false, true);
      } else {
        setTimeLeft(left);
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, idx, answered]);

  function loseLife() {
    if (practice || challenge) return; // fair challenges always play the same full set
    livesRef.current = Math.max(0, livesRef.current - 1);
    setLives(livesRef.current);
    if (livesRef.current <= 0) gameOverRef.current = true;
  }

  function commit(correct: boolean, didTimeOut = false) {
    if (answerLockRef.current || !round || finishedRef.current) return;
    answerLockRef.current = true;
    const timeMs = Date.now() - qStartRef.current;
    const earned = scoreForAnswer({ correct, difficulty, timed, timeMs, timeLimitMs: TIME_LIMIT_MS });
    setAnswered(true);
    setLastCorrect(correct);
    setTimedOut(didTimeOut);
    marksRef.current.push(correct);
    if (correct) {
      // Record the country for the collection (factCountry, or correctId when it's a cca3).
      const cca3 = round.factCountry?.cca3 ?? (/^[A-Z]{3}$/.test(round.correctId) ? round.correctId : undefined);
      if (cca3) hitsRef.current.push(cca3);
    }
    const before = scoreRef.current;
    scoreRef.current = Math.max(0, before + earned);
    setScore(scoreRef.current);
    // Show what really changed: "−50" at zero points never happened. Practice has no score.
    setGain(practice ? null : scoreRef.current - before);
    if (correct) {
      sound.correct();
      haptic.success();
      correctRef.current += 1;
      setStreak((s) => {
        const ns = s + 1;
        bestRef.current = Math.max(bestRef.current, ns);
        return ns;
      });
      if (round.factCountry) setFact(randomFact(round.factCountry, locale));
    } else {
      sound.wrong();
      haptic.error();
      setStreak(0);
      loseLife();
    }
  }

  function next() {
    if (!answered || advanceLockRef.current) return;
    advanceLockRef.current = true;
    if (gameOverRef.current || idx + 1 >= total) {
      doFinish();
      return;
    }
    setIdx(idx + 1);
    answerLockRef.current = false;
    setAnswered(false);
    setSelectedId(null);
    setTyped("");
    setHint(null);
    spellingRetryRef.current = false;
    setGain(null);
    setFact(null);
    setTimedOut(false);
    qStartRef.current = Date.now();
  }

  function pickOption(id: string) {
    if (answered || answerLockRef.current || finishedRef.current || !round) return;
    setSelectedId(id);
    commit(id === round.correctId);
  }

  function submitTyped() {
    if (answered) return;
    if (!typed.trim()) return;
    const res = matchAnswer(typed, round.accepted);
    if (res.status === "near" && !spellingRetryRef.current) {
      spellingRetryRef.current = true;
      setHint(t("refresh.quiz.retry"));
      return;
    }
    commit(res.status === "correct");
  }

  // progress fraction 0..1
  const progress = total > 0 ? (idx + (answered ? 1 : 0)) / total : 0;

  if (!round) {
    return <GameLoadState onExit={onExit} empty />;
  }

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t(`games.${gameId}.name`)} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && !challenge && <LivesPill lives={lives} max={MAX_LIVES} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 4000} /> : <RoundPill current={idx + 1} total={total} />}
      </GameTopBar>
      <div className="px-3 pt-2">
        <div className="mx-auto max-w-3xl">
          <ProgressBar value={progress} />
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-5">
        {/* Daily and Weekly mix question types; every prompt explains itself (and they have no tagline). */}
        {!isBoard && <p className="mb-2 text-center text-sm leading-relaxed text-muted-foreground">{t(`games.${gameId}.short`)}</p>}
        <AnimatePresence mode="wait">
          <motion.div
            key={round.key}
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -14 }}
            transition={{ duration: reducedMotion ? 0 : 0.22 }}
            onAnimationComplete={() => {
              // AnimatePresence mounts the next input after the previous card
              // exits, later than the round-index effect above.
              if (mode === "type" && !answerLockRef.current && window.matchMedia("(pointer: fine)").matches) {
                inputRef.current?.focus({ preventScroll: true });
              }
            }}
            className="flex flex-1 flex-col"
          >
            <div className="relative flex flex-1 items-center justify-center py-4">
              {answered && round.revealPrompt ? round.revealPrompt : round.prompt}
              <AnimatePresence>
                {gain != null && gain !== 0 && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, y: 0, scale: 0.8 }}
                    animate={{ opacity: 1, y: reducedMotion ? 0 : -28, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className={cn(
                      "pointer-events-none absolute right-2 top-2 rounded-full px-2.5 py-1 text-sm font-bold text-white",
                      gain > 0 ? "bg-success" : "bg-danger"
                    )}
                  >
                    {gain > 0 ? `+${gain}` : gain}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {mode === "choice" ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {round.options.map((o, optionIndex) => {
                  const isCorrect = o.id === round.correctId;
                  const isSelected = o.id === selectedId;
                  return (
                    <button
                      key={o.id}
                      disabled={answered}
                      onClick={() => pickOption(o.id)}
                      className={cn(
                        "relative flex min-h-14 min-w-0 items-center justify-center gap-2 break-words rounded-xl border px-4 py-3 text-center text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98]",
                        !answered && "border-border bg-card hover:border-primary/50 hover:bg-muted/50",
                        answered && isCorrect && "border-success bg-success/15 text-success",
                        answered && isSelected && !isCorrect && "border-danger bg-danger/15 text-danger",
                        answered && !isCorrect && !isSelected && "border-border bg-card opacity-50"
                      )}
                    >
                      {!answered && optionIndex < 9 && <kbd aria-hidden="true" className="absolute left-3 top-1/2 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-muted font-sans text-[11px] font-semibold text-muted-foreground [@media(pointer:fine)]:inline-flex">{optionIndex + 1}</kbd>}
                      <span className="min-w-0 break-words">{o.label}</span>
                      {answered && isCorrect && <Check className="h-4 w-4 shrink-0" aria-label={t("common.correct")} />}
                      {answered && isSelected && !isCorrect && <X className="h-4 w-4 shrink-0" aria-label={t("common.wrong")} />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      // Answering moves focus to "Next": without this the same key press
                      // would activate it and skip the solution.
                      e.preventDefault();
                      if (e.repeat) return;
                      if (answered) next();
                      else if (typed.trim()) submitTyped();
                    }}
                    disabled={answered}
                    aria-label={t(typePlaceholderKey)}
                    aria-describedby={hint && !answered ? "quiz-spelling-hint" : undefined}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="words"
                    enterKeyHint="go"
                    spellCheck={false}
                    placeholder={t(typePlaceholderKey)}
                    className="h-12 min-w-0 flex-1 rounded-xl border-2 border-border bg-card px-4 text-base outline-none focus:border-primary disabled:opacity-60"
                  />
                  {!answered && (
                    <Button
                      size="lg"
                      className="h-12 gap-2 px-4"
                      onClick={submitTyped}
                      disabled={!typed.trim()}
                      aria-label={t("type.submit")}
                    >
                      <CornerDownLeft className="h-4 w-4" aria-hidden /><span className="text-sm">{locale === "de" ? "Prüfen" : "Check"}</span>
                    </Button>
                  )}
                </div>
                {hint && !answered && (
                  <p id="quiz-spelling-hint" role="status" className="mt-2 text-center text-sm font-medium text-amber-800 dark:text-warning">{hint}</p>
                )}
              </div>
            )}

            <div ref={feedbackRef} className="mt-4 min-h-14 scroll-mb-24">
              <AnimatePresence>
                {answered && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn("space-y-3 rounded-2xl p-4", lastCorrect ? "bg-success/10" : "bg-danger/10")}
                    role="status"
                    aria-live="polite"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 text-sm font-semibold">
                        {lastCorrect ? (
                          <span className="flex items-center gap-1 text-success">
                            <Check className="h-5 w-5" /> {t("common.correct")}
                          </span>
                        ) : (
                          <span className="flex flex-col text-danger">
                            <span className="flex items-center gap-1">
                              <X className="h-5 w-5" /> {timedOut ? t("common.timeUp") : t("common.wrong")}
                            </span>
                            <span className="mt-1 text-sm font-medium leading-relaxed text-foreground">
                              {t("common.theAnswerWas", { answer: round.answerLabel })}
                              {gameOverRef.current && ` · ${t("common.gameOver")}`}
                            </span>
                          </span>
                        )}
                      </div>
                      <Button ref={nextRef} onClick={next} className="shrink-0 gap-1.5">
                        {gameOverRef.current || idx + 1 >= total ? (locale === "de" ? "Ergebnis" : "Results") : t("common.next")}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                    {lastCorrect && fact && (
                      <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/10 p-2.5 text-xs">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        <span>
                          <span className="font-semibold">{t("fact.learned")} </span>
                          {fact}
                        </span>
                      </div>
                    )}
                    {gameId === "flags" && getFlagPolicyNote(round.factCountry?.flag, locale) && (
                      <p className="rounded-xl border border-border bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">{getFlagPolicyNote(round.factCountry?.flag, locale)}</p>
                    )}
                    {!challenge && !isBoard && !gameOverRef.current && (
                      <FinishEarly done={idx + 1} total={total} practice={practice} onFinish={doFinish} />
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

