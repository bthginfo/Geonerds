"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Hand, Minus, Plus, Scaling, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { DailyGate } from "@/games/daily-gate";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { PuzzleWrapUp } from "@/games/puzzle-wrapup";
import {
  GUESS_STEPS, MAX_ROUND_POINTS, OVERSEAS_NOTE, bestStreak, buildSizeRun, deception, formatRatio, isClose, relativeError, roundAccuracy, shareBars, sizeShape, type SizeRound,
} from "./generator";
import { SizeStage } from "./stage";

const GAME_ID = "size-up";
const START_INDEX = GUESS_STEPS.indexOf(3);

interface Outcome { guess: number; accuracy: number; points: number; close: boolean }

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
  const nextRef = useRef<HTMLButtonElement>(null);
  const guess = GUESS_STEPS[index];
  const small = countryName(round.small, locale), large = countryName(round.large, locale);
  const names = { small, large };
  const smallInflation = sizeShape(round.small.cca3).inflation, largeInflation = sizeShape(round.large.cca3).inflation;

  useEffect(() => { if (phase === "done") nextRef.current?.focus({ preventScroll: true }); }, [phase]);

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

  const looks = Math.max(round.apparent, 0.1);
  const inflated = Math.max(smallInflation, largeInflation) >= 1.5 ? (smallInflation >= largeInflation ? { country: small, n: smallInflation } : { country: large, n: largeInflation }) : null;
  /** The guess sits nearer to what the world map suggests than to the truth. */
  const fooled = deception(round) >= 1.4 && relativeError(guess, Math.max(1, round.apparent)) < relativeError(guess, round.ratio);
  const verdict = !outcome ? "" : outcome.accuracy >= 900 ? "sizeup.perfect" : outcome.close ? "sizeup.close" : outcome.accuracy >= 250 ? "sizeup.off" : fooled ? "sizeup.fooled" : "sizeup.wayOff";

  return (
    <div className="flex flex-col gap-3">
      <div className="text-center">
        <h1 className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-lg font-bold leading-snug sm:text-xl">
          <span className="flex min-w-0 items-center gap-2"><FlagImage code={round.small.flag} className="h-5 shrink-0 rounded" />{small}</span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex min-w-0 items-center gap-2"><FlagImage code={round.large.flag} className="h-5 shrink-0 rounded" />{large}</span>
        </h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground">{t("sizeup.question")}</p>
      </div>
      <div className="relative h-[clamp(240px,43svh,430px)] overflow-hidden rounded-3xl shadow-lg ring-1 ring-black/10 dark:ring-white/10">
        <SizeStage
          round={round}
          phase={phase === "play" ? "play" : "reveal"}
          guess={guess}
          guessLabel={t("sizeup.guessLine", { n: formatRatio(guess, locale) })}
          skip={skip}
          reducedMotion={reducedMotion}
          label={t(trueSize ? "sizeup.stageLabelTrue" : "sizeup.stageLabel", names)}
          onTrueSize={() => setTrueSize(true)}
          onCount={setCount}
          onDone={finishReveal}
        />
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-sm transition-colors", trueSize ? "bg-emerald-700 text-white" : "bg-slate-900/80 text-white")}>
            {trueSize ? <Scaling className="h-3.5 w-3.5" aria-hidden /> : <Hand className="h-3.5 w-3.5" aria-hidden />}
            {t(trueSize ? "sizeup.trueView" : "sizeup.mapView")}
          </span>
          <AnimatePresence>
            {trueSize && <motion.span
              initial={reducedMotion ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl bg-amber-300 px-3 py-1 text-3xl font-black tabular-nums leading-tight text-amber-950 shadow-md" aria-hidden
            >{formatRatio(count, locale)}×</motion.span>}
          </AnimatePresence>
        </div>
      </div>

      {outcome ? (
        <motion.section
          initial={reducedMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className={cn("rounded-3xl border-2 p-4", outcome.close ? "border-success/50 bg-success/10" : "border-warning/40 bg-warning/10")}
        >
          <div role="status">
            <p className={cn("flex flex-wrap items-center gap-2 text-base font-bold", outcome.close ? "text-success" : "text-foreground")}>
              {outcome.close ? <Check className="h-5 w-5" aria-hidden /> : <X className="h-5 w-5 text-danger" aria-hidden />}
              {t(verdict)}
              {!practice && <span className="rounded-lg bg-amber-300 px-2 py-0.5 text-sm tabular-nums text-amber-950">+{formatNumber(outcome.points, locale)}</span>}
            </p>
            <p className="mt-1 font-semibold">{t("sizeup.result", { n: formatRatio(round.ratio, locale), guess: formatRatio(outcome.guess, locale) })}</p>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {round.apparent < 0.97 ? t("sizeup.learnSmaller", { ...names, n: formatRatio(round.ratio, locale) }) : t("sizeup.learnMap", { n: formatRatio(looks, locale) })}{" "}
            {inflated && t("sizeup.learnInflated", { country: inflated.country, n: formatRatio(inflated.n, locale) })}
          </p>
          <p className="mt-1 text-xs leading-relaxed tabular-nums text-muted-foreground">
            {small} {formatNumber(round.small.area, locale)} km² · {large} {formatNumber(round.large.area, locale)} km²
            {(OVERSEAS_NOTE.has(round.small.cca3) || OVERSEAS_NOTE.has(round.large.cca3)) && <> · {t("sizeup.overseas")}</>}
          </p>
          <Button ref={nextRef} className="mt-3 w-full" size="lg" onClick={onNext}>{t(last ? "sizeup.finish" : "sizeup.next")}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </motion.section>
      ) : (
        <section className="rounded-3xl bg-card p-4 shadow-sm ring-1 ring-border">
          <div className="flex items-center justify-between gap-3">
            <Button variant="secondary" size="icon" aria-label={t("sizeup.less")} disabled={phase !== "play" || index === 0} onClick={() => step(-1)}><Minus className="h-5 w-5" aria-hidden /></Button>
            <p className="text-center" aria-hidden>
              <span className="block text-4xl font-black tabular-nums leading-none">{formatRatio(guess, locale)}×</span>
              <span className="mt-1 block text-xs font-semibold text-muted-foreground">{t("sizeup.byArea")}</span>
            </p>
            <Button variant="secondary" size="icon" aria-label={t("sizeup.more")} disabled={phase !== "play" || index === GUESS_STEPS.length - 1} onClick={() => step(1)}><Plus className="h-5 w-5" aria-hidden /></Button>
          </div>
          <input
            type="range" min={0} max={GUESS_STEPS.length - 1} step={1} value={index} disabled={phase !== "play"}
            onChange={(e) => setIndex(Number(e.target.value))}
            onKeyDown={(e) => { if (e.key === "Enter" && phase === "play") setPhase("reveal"); }}
            aria-label={t("sizeup.slider")} aria-valuetext={t("sizeup.times", { n: formatRatio(guess, locale) })}
            className="mt-2 h-11 w-full cursor-pointer accent-primary"
          />
          {phase === "play"
            ? <Button className="mt-1 w-full" size="lg" onClick={() => { haptic.tap(); setPhase("reveal"); }}><Scaling className="h-5 w-5" aria-hidden />{t("sizeup.confirm")}</Button>
            : <Button className="mt-1 w-full" size="lg" variant="secondary" onClick={() => setSkip(true)}>{t("sizeup.skip")}</Button>}
        </section>
      )}
    </div>
  );
}

export function SizeUpGame(handlers: PlayHandlers) {
  return <DailyGate gameId={GAME_ID} handlers={handlers}>{(active) => <SizeUpRun {...active} />}</DailyGate>;
}

function SizeUpRun(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const { difficulty, variant, practice, challenge, onExit, onFinish } = handlers;
  const [startedAt] = useState(() => Date.now());
  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant, difficulty, seed: handlers.seed, challenge }));
  const [puzzleNumber] = useState(() => dailyPuzzleNumber(new Date(startedAt)));
  const daily = isDailyVariant(variant) && !challenge;
  const rounds = useMemo(() => buildSizeRun(difficulty, seed), [difficulty, seed]);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [wrap, setWrap] = useState<{ share: string; streak: number; solved: boolean; durationMs: number } | null>(null);
  const finished = useRef(false);
  const score = outcomes.reduce((sum, o) => sum + o.points, 0);
  const closes = outcomes.map((o) => o.close);
  const close = closes.filter(Boolean).length;
  let streak = 0;
  for (let i = closes.length - 1; i >= 0 && closes[i]; i--) streak++;

  function next() {
    if (index + 1 < rounds.length) { setIndex(index + 1); window.scrollTo({ top: 0 }); return; }
    const difficultyLabel = t(`difficulty.${difficulty}`), name = t("games.size-up.name");
    const header = daily ? `GeoNerds ${name} #${puzzleNumber} (${difficultyLabel})` : `GeoNerds ${name} · ${t(challenge ? "sizeup.kickerChallenge" : "sizeup.kickerEndless")} (${difficultyLabel})`;
    const share = `${header}\n${shareBars(outcomes.map((o) => o.accuracy))}\n${t("sizeup.shareTotal", { close, total: rounds.length, score: formatNumber(score, locale) })}\ngeo-nerds.com`;
    const solved = outcomes.reduce((sum, o) => sum + o.accuracy, 0) >= rounds.length * MAX_ROUND_POINTS * 0.5;
    if (daily && !practice) writeDailyRecord(GAME_ID, difficulty, { solved, score, share, at: Date.now() });
    sound.finish();
    if (solved) haptic.success();
    setWrap({ share, solved, streak: daily && !practice ? dailyStreak(GAME_ID) : 0, durationMs: Math.max(500, Date.now() - startedAt) });
    window.scrollTo({ top: 0 });
  }

  function finish() {
    if (finished.current || !wrap) return;
    finished.current = true;
    onFinish({ score, correct: close, total: rounds.length, bestStreak: bestStreak(closes), durationMs: wrap.durationMs, marks: closes });
  }
  useCommitOnLeave(finish, { active: Boolean(wrap), hiddenMs: 20_000 });

  const kicker = [
    daily ? t("sizeup.kickerDaily", { n: puzzleNumber }) : t(challenge ? "sizeup.kickerChallenge" : "sizeup.kickerEndless"),
    t(`difficulty.${difficulty}`), practice ? t("sizeup.kickerPractice") : "",
  ].filter(Boolean).join(" · ");

  return <>
    <GameTopBar title={t("games.size-up.name")} onExit={wrap ? finish : onExit} compactMobileTitle>
      <StreakPill value={streak} />
      <RoundPill current={Math.min(index + 1, rounds.length)} total={rounds.length} />
      {!practice && <ScorePill value={score} />}
    </GameTopBar>
    <main className="mx-auto w-full max-w-2xl px-4 pb-8 pt-3">
      <ProgressBar value={outcomes.length / rounds.length} />
      <p className="my-2 text-center text-xs font-bold text-primary">{kicker}</p>
      {wrap ? <div className="flex flex-col gap-4">
        <PuzzleWrapUp
          solved={wrap.solved}
          title={t(wrap.solved ? "sizeup.titleGreat" : "sizeup.titleDone")}
          detail={[t(practice ? "sizeup.detailPractice" : "sizeup.detail", { close, total: rounds.length, score: formatNumber(score, locale) }), wrap.streak > 0 ? t("sizeup.streak", { n: wrap.streak }) : ""].filter(Boolean).join(" ")}
          share={practice ? undefined : wrap.share}
          daily={daily}
          onContinue={finish}
        />
        <section className="rounded-3xl bg-card p-4 ring-1 ring-border">
          <h2 className="mb-3 text-sm font-bold">{t("sizeup.summary")}</h2>
          <ol className="flex flex-col gap-2">
            {rounds.map((round, i) => <li key={round.small.cca3} className="flex items-center gap-3 rounded-xl bg-muted/60 px-3 py-2">
              {outcomes[i]?.close ? <Check className="h-4 w-4 shrink-0 text-success" aria-hidden /> : <X className="h-4 w-4 shrink-0 text-danger" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{countryName(round.small, locale)} → {countryName(round.large, locale)}</p>
                <p className="text-xs tabular-nums text-muted-foreground">{t("sizeup.summaryRow", { n: formatRatio(round.ratio, locale), guess: formatRatio(outcomes[i]?.guess ?? 0, locale) })}</p>
              </div>
              {!practice && <span className="shrink-0 text-sm font-bold tabular-nums">{t("sizeup.points", { n: formatNumber(outcomes[i]?.points ?? 0, locale) })}</span>}
            </li>)}
          </ol>
        </section>
      </div> : <RoundView
        key={index}
        round={rounds[index]}
        last={index + 1 === rounds.length}
        practice={practice}
        multiplier={DIFFICULTY_MULTIPLIER[difficulty]}
        onOutcome={(outcome) => setOutcomes((all) => all.length === index ? [...all, outcome] : all)}
        onNext={next}
      />}
    </main>
  </>;
}
