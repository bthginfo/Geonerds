"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, CircleDot, Eraser, Eye, X } from "lucide-react";
import { countryName } from "@/data/countries";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { cn, formatNumber } from "@/lib/utils";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { countryAccepted } from "@/games/aliases";
import { AnswerPanel, VisualGameFrame, useVisualSession, type VisualPlayHandlers, type VisualSessionUI } from "@/games/flag-pie/game-kit";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { DailyGate } from "@/games/daily-gate";
import { PuzzleWrapUp } from "@/games/puzzle-wrapup";
import { ScratchCanvas, type ScratchCanvasHandle } from "./scratch-canvas";
import { buildScratchRun, displayPercent, scratchScore, scratchShareText, type ScratchOutcome, type ScratchRound } from "./generator";

const GAME_ID = "flag-scratch";

function ScratchRoundView({ round, session, handlers, onOutcome, onNext, isLast }: {
  round: ScratchRound;
  session: VisualSessionUI;
  handlers: VisualPlayHandlers;
  onOutcome: (outcome: ScratchOutcome) => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const { t, locale } = useT();
  const reducedMotion = Boolean(useReducedMotion());
  const canvasRef = useRef<ScratchCanvasHandle>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [coverage, setCoverage] = useState(0);
  const [spotsUsed, setSpotsUsed] = useState(0);
  const [final, setFinal] = useState<ScratchOutcome | null>(null);
  const answered = Boolean(session.answer);
  const name = countryName(round.answer, locale);
  const policyNote = getFlagPolicyNote(round.answer.flag, locale);
  const shownCoverage = final ? final.revealed : coverage;
  const spotsLeft = round.spots.length - spotsUsed;

  useEffect(() => {
    if (!final) return;
    feedbackRef.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
  }, [final, reducedMotion]);

  function answer(correct: boolean) {
    if (answered || final) return;
    const revealed = canvasRef.current?.measure() ?? coverage;
    const points = handlers.practice ? 0 : scratchScore(revealed, correct, handlers.difficulty);
    const outcome = { cca3: round.answer.cca3, correct, revealed, points };
    setFinal(outcome);
    setCoverage(revealed);
    onOutcome(outcome);
    session.commit(correct, points);
  }

  function revealSpot() {
    if (answered || spotsLeft <= 0) return;
    canvasRef.current?.revealSpot(round.spots[spotsUsed]);
    setSpotsUsed(spotsUsed + 1);
  }

  return <>
    <div className="flex flex-col gap-3">
      <h1 className="text-center text-lg font-bold sm:text-xl">{t("flagscratch.prompt")}</h1>
      <motion.div
        className="relative mx-auto w-full overflow-hidden rounded-xl bg-muted shadow-md ring-1 ring-black/10 dark:ring-white/10"
        style={{ aspectRatio: String(round.ratio), maxWidth: `min(100%, calc(42svh * ${round.ratio}))` }}
        animate={final && !reducedMotion ? { scale: [1, 1.03, 1] } : undefined}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <div className={cn("absolute inset-0", !ready && "invisible")} aria-hidden={!answered}>
          <FlagImage code={round.answer.flag} alt={answered ? name : ""} rounded={false} className="h-full w-full ring-0" />
        </div>
        <motion.div
          className="absolute inset-0"
          initial={false}
          animate={answered ? { opacity: 0, scale: reducedMotion ? 1 : 1.06, filter: reducedMotion ? "none" : "blur(4px)" } : { opacity: 1, scale: 1, filter: "none" }}
          transition={{ duration: reducedMotion ? 0 : 0.6, ease: "easeOut" }}
          style={{ pointerEvents: answered ? "none" : "auto" }}
          aria-hidden={answered}
        >
          <ScratchCanvas
            ref={canvasRef}
            ratio={round.ratio}
            disabled={answered}
            reducedMotion={reducedMotion}
            label={t("flagscratch.foilLabel")}
            ariaLabel={t("flagscratch.canvasLabel")}
            onCoverage={(fraction) => { if (!answered) setCoverage(fraction); }}
            onReady={() => setReady(true)}
          />
        </motion.div>
      </motion.div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold" aria-live="polite" aria-atomic="true">
          <span className="flex items-center gap-1.5 tabular-nums text-muted-foreground"><Eye className="h-4 w-4" aria-hidden />{t("flagscratch.revealed", { n: displayPercent(shownCoverage) })}</span>
          {!handlers.practice && !answered && <span className="rounded-md border border-amber-500/40 bg-amber-300/20 px-2 py-0.5 tabular-nums text-amber-900 dark:text-amber-200">
            {t("flagscratch.worth", { n: formatNumber(scratchScore(coverage, true, handlers.difficulty), locale) })}
          </span>}
        </div>
        {!answered && <Button variant="outline" size="sm" onClick={revealSpot} disabled={spotsLeft <= 0} className="shrink-0">
          <CircleDot className="h-4 w-4" aria-hidden />
          {spotsLeft > 0 ? <>{t("flagscratch.revealSpot")}<span className="text-xs font-normal text-muted-foreground">{t("flagscratch.spotsLeft", { n: spotsLeft })}</span></> : t("flagscratch.noSpots")}
        </Button>}
      </div>
    </div>
    <AnswerPanel mode={handlers.mode} options={round.options.map((country) => ({ id: country.cca3, label: countryName(country, locale) }))}
      correctId={round.answer.cca3} accepted={countryAccepted(round.answer)} answered={answered} onAnswer={answer} />
    {final && <motion.div
      ref={feedbackRef}
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn("scroll-mt-16 rounded-2xl border-2 p-4", final.correct ? "border-emerald-600/50 bg-emerald-500/10" : "border-rose-600/45 bg-rose-500/10")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div role="status" aria-live="polite" className="min-w-0 flex-1">
          <p className={cn("flex items-center gap-2 text-sm font-bold", final.correct ? "text-emerald-800 dark:text-emerald-300" : "text-rose-800 dark:text-rose-300")}>
            {final.correct ? <Check className="h-5 w-5" aria-hidden /> : <X className="h-5 w-5" aria-hidden />}
            {t(final.correct ? "flagscratch.correct" : "flagscratch.wrong")}
            {final.points > 0 && <span className="rounded-md bg-amber-300/80 px-2 py-0.5 text-xs tabular-nums text-slate-900">+{formatNumber(final.points, locale)}</span>}
          </p>
          <p className="mt-1 break-words text-base font-semibold">{name}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t(final.correct ? "flagscratch.feedbackRevealed" : "flagscratch.feedbackRevealedWrong", { n: displayPercent(final.revealed) })}
          </p>
        </div>
        <Button onClick={onNext} className="shrink-0 gap-2" autoFocus>
          {t(isLast ? "flagscratch.finish" : "flagscratch.next")}<ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      {policyNote && <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-muted-foreground">{policyNote}</p>}
    </motion.div>}
  </>;
}

function Summary({ rounds, outcomes, practice }: { rounds: ScratchRound[]; outcomes: ScratchOutcome[]; practice: boolean }) {
  const { t, locale } = useT();
  return (
    <section className="rounded-3xl border border-border bg-card p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><Eraser className="h-4 w-4 text-primary" aria-hidden />{t("flagscratch.summaryTitle")}</h2>
      <ol className="flex flex-col gap-2">
        {rounds.map((round, index) => {
          const outcome = outcomes[index];
          const correct = Boolean(outcome?.correct);
          return (
            <li key={round.answer.cca3} className="flex items-center gap-3 rounded-xl bg-muted/60 p-2 pr-3">
              <span className="flex h-10 w-14 shrink-0 items-center justify-center"><FlagImage code={round.answer.flag} alt="" className={cn("rounded-md", round.ratio >= 1.4 ? "w-14" : "h-10")} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{countryName(round.answer, locale)}</p>
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3">
                  <p className="text-xs tabular-nums text-muted-foreground">{t("flagscratch.summaryRevealed", { n: displayPercent(outcome?.revealed ?? 0) })}</p>
                  <p className={cn("flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums", correct ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300")}>
                    {correct ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                    {correct ? (practice ? t("flagscratch.correct") : t("flagscratch.points", { n: formatNumber(outcome!.points, locale) })) : t("flagscratch.summaryMissed")}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function FlagScratchGame(handlers: VisualPlayHandlers) {
  return <DailyGate gameId={GAME_ID} handlers={handlers}>{(active) => <FlagScratchRun {...active} />}</DailyGate>;
}

function FlagScratchRun(handlers: VisualPlayHandlers) {
  const { t, locale } = useT();
  const [startedAt] = useState(() => Date.now());
  const [seed] = useState(() => puzzleSeed(GAME_ID, { variant: handlers.variant, difficulty: handlers.difficulty, seed: handlers.seed, challenge: handlers.challenge }));
  const daily = isDailyVariant(handlers.variant) && !handlers.challenge;
  const [puzzleNumber] = useState(() => dailyPuzzleNumber(new Date(startedAt)));
  const rounds = useMemo(() => buildScratchRun(handlers.difficulty, seed), [handlers.difficulty, seed]);
  const hits = useMemo(() => rounds.map((round) => round.answer.cca3), [rounds]);
  const session = useVisualSession({ ...handlers, total: rounds.length, hits });
  const [outcomes, setOutcomes] = useState<ScratchOutcome[]>([]);
  const [wrap, setWrap] = useState<{ share: string; streak: number } | null>(null);
  const wrappedRef = useRef(false);
  const round = rounds[session.index];
  const isLast = session.index + 1 >= rounds.length;

  const correctCount = outcomes.filter((outcome) => outcome.correct).length;
  const score = session.stats.score;

  function finishRun() {
    if (wrappedRef.current) return;
    wrappedRef.current = true;
    const difficultyLabel = t(`difficulty.${handlers.difficulty}`);
    const gameName = t("games.flag-scratch.name");
    const header = daily
      ? `GeoNerds ${gameName} #${puzzleNumber} (${difficultyLabel})`
      : `GeoNerds ${gameName} · ${t(handlers.challenge ? "flagscratch.kickerChallenge" : "flagscratch.shareEndless")} (${difficultyLabel})`;
    const share = scratchShareText(header, outcomes, t("flagscratch.shareTotal", { correct: correctCount, total: rounds.length, score: formatNumber(score, locale) }));
    const solved = correctCount >= 3;
    if (daily && !handlers.practice) writeDailyRecord(GAME_ID, handlers.difficulty, { solved, score, share, at: Date.now() }, new Date(startedAt));
    sound.finish();
    if (solved) haptic.success();
    setWrap({ share, streak: daily && !handlers.practice ? dailyStreak(GAME_ID, new Date(startedAt)) : 0 });
  }

  function onNext() {
    if (isLast) finishRun();
    else session.next();
  }

  const kicker = [
    daily ? t("flagscratch.kickerDaily", { n: puzzleNumber }) : t(handlers.challenge ? "flagscratch.kickerChallenge" : "flagscratch.kickerEndless"),
    t(`difficulty.${handlers.difficulty}`),
    handlers.practice ? t("flagscratch.kickerPractice") : "",
  ].filter(Boolean).join(" · ");

  return <VisualGameFrame gameId={GAME_ID} session={session} handlers={wrap ? { ...handlers, onExit: session.next } : handlers}>
    <p className="-mb-2 text-center text-xs font-bold uppercase tracking-[0.16em] text-primary">{kicker}</p>
    {wrap ? <>
      <PuzzleWrapUp
        solved={correctCount >= 3}
        title={t(correctCount >= 3 ? "flagscratch.titleGreat" : "flagscratch.titleDone")}
        detail={[
          t(handlers.practice ? "flagscratch.detailPractice" : "flagscratch.detail", { correct: correctCount, total: rounds.length, score: formatNumber(score, locale) }),
          wrap.streak > 0 ? t("flagscratch.streak", { n: wrap.streak }) : "",
        ].filter(Boolean).join(" ")}
        share={handlers.practice ? undefined : wrap.share}
        daily={daily}
        onContinue={() => session.next()}
      />
      <Summary rounds={rounds} outcomes={outcomes} practice={handlers.practice} />
    </> : round && <ScratchRoundView
      key={`${session.index}:${round.answer.cca3}`}
      round={round}
      session={session}
      handlers={handlers}
      isLast={isLast}
      onNext={onNext}
      onOutcome={(outcome) => setOutcomes((current) => current.length === session.index ? [...current, outcome] : current)}
    />}
  </VisualGameFrame>;
}
