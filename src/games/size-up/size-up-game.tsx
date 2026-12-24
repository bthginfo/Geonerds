"use client";

import { useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { FastForward, Globe2, Minus, Plus, Scaling } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import type { PlayHandlers } from "@/components/game/game-shell";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import type { Country } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import {
  GUESS_STEPS, MAX_ROUND_POINTS, OVERSEAS_NOTE, bestStreak, buildSizeRun, deception, formatRatio, isClose, relativeError, roundAccuracy, shareBars, sizeShape, type SizeRound,
} from "./generator";
import { SizeStage } from "./stage";

const GAME_ID = "size-up";
const START_INDEX = GUESS_STEPS.indexOf(3);

interface Outcome { guess: number; accuracy: number; points: number; close: boolean }

function Side({ country, name }: { country: Country; name: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5" aria-hidden>
      <FlagImage code={country.flag} alt="" className="h-8 rounded-md shadow-sm lg:h-11" />
      <span className="max-w-full text-balance break-words text-center text-[13px] font-semibold leading-tight lg:text-[15px]">{name}</span>
    </div>
  );
}

function RoundView({ round, last, practice, multiplier, onOutcome, onNext }: {
  round: SizeRound; last: boolean; practice: boolean; multiplier: number;
  onOutcome: (outcome: Outcome) => void; onNext: () => void;
}) {
  const { t, locale } = useT();
  const reducedMotion = Boolean(useReducedMotion());
  const [index, setIndex] = useState(START_INDEX);
  const [phase, setPhase] = useState<"play" | "reveal" | "done">("play");
  const [skip, setSkip] = useState(false);
  const [trueSize, setTrueSize] = useState(false);
  const [count, setCount] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const doneRef = useRef(false);
  const guess = GUESS_STEPS[index];
  const small = countryName(round.small, locale), large = countryName(round.large, locale);
  const names = { small, large };
  const smallInflation = sizeShape(round.small.cca3).inflation, largeInflation = sizeShape(round.large.cca3).inflation;

  function finishReveal() {
    if (doneRef.current) return;
    doneRef.current = true;
    const accuracy = roundAccuracy(guess, round.ratio);
    const result = { guess, accuracy, points: practice ? 0 : Math.round(accuracy * multiplier), close: isClose(guess, round.ratio) };
    if (result.close) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    setOutcome(result);
    setPhase("done");
    onOutcome(result);
  }
  const step = (delta: number) => { haptic.tap(); setIndex((i) => Math.min(GUESS_STEPS.length - 1, Math.max(0, i + delta))); };
  const reveal = () => { haptic.tap(); setPhase("reveal"); };

  const looks = Math.max(round.apparent, 0.1);
  const inflated = Math.max(smallInflation, largeInflation) >= 1.5 ? (smallInflation >= largeInflation ? { country: small, n: smallInflation } : { country: large, n: largeInflation }) : null;
  /** The guess sits nearer to what the world map suggests than to the truth. */
  const fooled = deception(round) >= 1.4 && relativeError(guess, Math.max(1, round.apparent)) < relativeError(guess, round.ratio);
  const verdict = !outcome ? "" : outcome.accuracy >= 900 ? "sizeup.perfect" : outcome.close ? "sizeup.close" : outcome.accuracy >= 250 ? "sizeup.off" : fooled ? "sizeup.fooled" : "sizeup.wayOff";

  return (
    <div className="map-stage">
      <div className="area-head text-center lg:text-left">
        <h2 className="prompt-in text-balance font-display text-[22px] font-bold leading-tight lg:text-4xl lg:leading-[1.05]">{t("sizeup.question")}</h2>
        <p className="mt-2 hidden text-[15px] leading-relaxed text-muted-foreground lg:block">{t("sizeup.setupNote")}</p>
      </div>

      <div className="area-map map-sea">
        <SizeStage
          round={round}
          phase={phase === "play" ? "play" : "reveal"}
          guess={guess}
          guessLabel={t("sizeup.guessLine", { n: formatRatio(guess, locale) })}
          largeName={large}
          skip={skip}
          reducedMotion={reducedMotion}
          label={t(trueSize ? "sizeup.stageLabelTrue" : "sizeup.stageLabel", names)}
          onTrueSize={() => setTrueSize(true)}
          onCount={setCount}
          onDone={finishReveal}
        />
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className={cn("inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-white shadow-md transition-colors", trueSize ? "bg-emerald-700" : "bg-slate-900/80")}>
            {trueSize ? <Scaling className="h-4 w-4" aria-hidden /> : <Globe2 className="h-4 w-4" aria-hidden />}
            {t(trueSize ? "sizeup.trueView" : "sizeup.mapView")}
          </span>
          {trueSize && (
            <motion.span
              initial={reducedMotion ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl bg-amber-300 px-3.5 py-1 font-display text-4xl font-bold tabular-nums leading-tight text-amber-950 shadow-md lg:text-6xl" aria-hidden
            >{formatRatio(count, locale)}×</motion.span>
          )}
        </div>
      </div>

      <div className="area-panel">
        {outcome ? (
          <AnswerDock
            className="-mt-2.5 -mb-3 lg:mt-0"
            good={outcome.close}
            title={t(verdict)}
            answer={t("sizeup.fits", { n: formatRatio(round.ratio, locale) })}
            points={outcome.points}
            last={last}
            onNext={onNext}
            nextLabel={last ? undefined : t("sizeup.next")}
          >
            <p>
              {t("sizeup.youSaid", { n: formatRatio(outcome.guess, locale) })}{" "}
              {round.apparent < 0.97 ? t("sizeup.learnSmaller") : t("sizeup.learnMap", { n: formatRatio(looks, locale) })}{" "}
              {inflated && t("sizeup.learnInflated", { country: inflated.country, n: formatRatio(inflated.n, locale) })}
            </p>
            <p className="tabular-nums">
              {t("sizeup.areas", { small, large, a: formatNumber(round.small.area, locale), b: formatNumber(round.large.area, locale) })}
              {(OVERSEAS_NOTE.has(round.small.cca3) || OVERSEAS_NOTE.has(round.large.cca3)) && ` ${t("sizeup.overseas")}`}
            </p>
          </AnswerDock>
        ) : (
          <div className="mx-auto max-w-lg">
            <div className="flex items-start justify-center gap-2 pb-1 lg:pb-3">
              <span className="sr-only">{t("sizeup.claim", { ...names, n: formatRatio(guess, locale) })}</span>
              <span className="flex shrink-0 items-center gap-1.5 font-display font-bold leading-none" aria-hidden>
                <span className="min-w-[2.2ch] text-right text-[34px] tabular-nums text-primary lg:text-5xl">{formatRatio(guess, locale)}</span>
                <span className="text-2xl text-muted-foreground lg:text-3xl">×</span>
              </span>
              <Side country={round.small} name={small} />
              <span className="self-start pt-0.5 font-display text-2xl font-bold leading-none text-muted-foreground lg:pt-2 lg:text-3xl" aria-hidden>=</span>
              <Side country={round.large} name={large} />
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="icon" aria-label={t("sizeup.less")} disabled={phase !== "play" || index === 0} onClick={() => step(-1)}><Minus className="h-5 w-5" aria-hidden /></Button>
              <input
                type="range" min={0} max={GUESS_STEPS.length - 1} step={1} value={index} disabled={phase !== "play"}
                onChange={(e) => setIndex(Number(e.target.value))}
                onKeyDown={(e) => { if (e.key === "Enter" && phase === "play") reveal(); }}
                aria-label={t("sizeup.slider")} aria-valuetext={t("sizeup.times", { n: formatRatio(guess, locale) })}
                className="h-11 min-w-0 flex-1 cursor-pointer accent-primary"
              />
              <Button variant="secondary" size="icon" aria-label={t("sizeup.more")} disabled={phase !== "play" || index === GUESS_STEPS.length - 1} onClick={() => step(1)}><Plus className="h-5 w-5" aria-hidden /></Button>
            </div>
            {phase === "play"
              ? <Button className="mt-2 w-full lg:mt-4" size="lg" onClick={reveal}><Scaling className="h-5 w-5" aria-hidden />{t("sizeup.confirm")}</Button>
              : <Button className="mt-2 w-full lg:mt-4" size="lg" variant="secondary" onClick={() => setSkip(true)}><FastForward className="h-5 w-5" aria-hidden />{t("sizeup.skip")}</Button>}
          </div>
        )}
      </div>
    </div>
  );
}

const keyOf = (round: SizeRound) => `${round.small.cca3}-${round.large.cca3}`;

export function SizeUpGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const { difficulty, variant, practice, challenge, onExit, onFinish } = handlers;
  const [startedAt] = useState(() => Date.now());
  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant, difficulty, seed: handlers.seed, challenge }));
  const [puzzleNumber] = useState(() => dailyPuzzleNumber(new Date(startedAt)));
  const daily = isDailyVariant(variant) && !challenge;
  // Practising mistakes: only the pairs that were far off.
  const only = useGameInfo()?.only;
  const rounds = useMemo(() => buildSizeRun(difficulty, seed).filter((round) => !only || only.has(keyOf(round))), [difficulty, seed, only]);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const finished = useRef(false);
  const score = outcomes.reduce((sum, o) => sum + o.points, 0);
  const closes = outcomes.map((o) => o.close);
  const close = closes.filter(Boolean).length;
  const complete = outcomes.length === rounds.length;
  let streak = 0;
  for (let i = closes.length - 1; i >= 0 && closes[i]; i--) streak++;

  function finish() {
    if (finished.current || !complete) return;
    finished.current = true;
    const difficultyLabel = t(`difficulty.${difficulty}`), name = t("games.size-up.name");
    const header = daily ? `GeoNerds ${name} #${puzzleNumber} (${difficultyLabel})` : `GeoNerds ${name} (${difficultyLabel})`;
    const share = `${header}\n${shareBars(outcomes.map((o) => o.accuracy))}\n${t("sizeup.shareTotal", { close, total: rounds.length, score: formatNumber(score, locale) })}\ngeo-nerds.com`;
    const solved = outcomes.reduce((sum, o) => sum + o.accuracy, 0) >= rounds.length * MAX_ROUND_POINTS * 0.5;
    if (daily && !practice) writeDailyRecord(GAME_ID, difficulty, { solved, score, share, at: Date.now() });
    if (solved) haptic.success();
    const days = daily && !practice ? dailyStreak(GAME_ID) : 0;
    onFinish({
      score, correct: close, total: rounds.length, bestStreak: bestStreak(closes), durationMs: Math.max(500, Date.now() - startedAt), marks: closes,
      review: rounds.map((round, i) => ({
        key: keyOf(round),
        good: outcomes[i].close,
        flag: round.small.flag,
        answer: t("sizeup.reviewRow", { small: countryName(round.small, locale), large: countryName(round.large, locale), n: formatRatio(round.ratio, locale) }),
        picked: `${formatRatio(outcomes[i].guess, locale)}×`,
      })),
      wrap: {
        title: t(solved ? "sizeup.titleGreat" : "sizeup.titleDone"),
        detail: [t("sizeup.detail", { close, total: rounds.length }), days > 1 ? t("sizeup.streak", { n: days }) : ""].filter(Boolean).join(" "),
        share: practice ? undefined : share,
        daily: daily && !practice,
      },
    });
  }
  useCommitOnLeave(finish, { active: complete, hiddenMs: 20_000 });

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.size-up.name")} onExit={complete ? finish : onExit} leave={complete ? undefined : { done: outcomes.length, total: rounds.length, practice, challenge }}>
        {!practice && <StreakPill value={streak} />}
        <RoundPill current={Math.min(index + 1, rounds.length)} total={rounds.length} />
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={outcomes.length / rounds.length} />
      <RoundView
        key={index}
        round={rounds[index]}
        last={index + 1 === rounds.length}
        practice={practice}
        multiplier={DIFFICULTY_MULTIPLIER[difficulty]}
        onOutcome={(outcome) => setOutcomes((all) => all.length === index ? [...all, outcome] : all)}
        onNext={() => { if (index + 1 < rounds.length) setIndex(index + 1); else finish(); }}
      />
    </div>
  );
}
