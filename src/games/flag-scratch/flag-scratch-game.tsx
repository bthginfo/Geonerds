"use client";

import { useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CircleDot } from "lucide-react";
import { countryName } from "@/data/countries";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { cn, formatNumber } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import { countryAccepted } from "@/games/aliases";
import { usePracticeRounds } from "@/components/game/game-help";
import { AnswerPanel, RoundFeedback, VisualGameFrame, VisualStage, useVisualSession, type VisualPlayHandlers, type VisualSessionUI } from "@/games/flag-pie/game-kit";
import { dailyPuzzleNumber, isDailyVariant, puzzleSeed, writeDailyRecord } from "@/games/puzzle-kit";
import { DailyGate } from "@/games/daily-gate";
import { ScratchCanvas, type ScratchCanvasHandle } from "./scratch-canvas";
import { buildScratchRun, displayPercent, scratchScore, scratchShareText, type ScratchOutcome, type ScratchRound } from "./generator";

const GAME_ID = "flag-scratch";

function ScratchRoundView({ round, session, handlers, onOutcome, onNext }: {
  round: ScratchRound;
  session: VisualSessionUI;
  handlers: VisualPlayHandlers;
  onOutcome: (outcome: ScratchOutcome) => void;
  onNext: () => void;
}) {
  const { t, locale } = useT();
  const de = locale === "de";
  const reducedMotion = Boolean(useReducedMotion());
  const canvasRef = useRef<ScratchCanvasHandle>(null);
  const [ready, setReady] = useState(false);
  const [coverage, setCoverage] = useState(0);
  const [spotsUsed, setSpotsUsed] = useState(0);
  const [final, setFinal] = useState<ScratchOutcome | null>(null);
  const answered = Boolean(session.answer);
  // A blind guess would be worth the full points.
  const untouched = coverage < 0.015 && spotsUsed === 0;
  const name = countryName(round.answer, locale);
  const policyNote = getFlagPolicyNote(round.answer.flag, locale);
  const shownCoverage = final ? final.revealed : coverage;
  const spotsLeft = round.spots.length - spotsUsed;
  const picked = session.answer?.correct ? undefined : round.options.find((country) => countryName(country, locale) === session.answer?.picked);

  function answer(correct: boolean, value?: string) {
    if (answered || final) return;
    const revealed = canvasRef.current?.measure() ?? coverage;
    const points = handlers.practice ? 0 : scratchScore(revealed, correct, handlers.difficulty);
    const outcome = { cca3: round.answer.cca3, correct, revealed, points };
    setFinal(outcome);
    setCoverage(revealed);
    onOutcome(outcome);
    const other = round.options.find((country) => country.cca3 === value);
    session.commit(correct, points, other ? countryName(other, locale) : value);
  }

  function revealSpot() {
    if (answered || spotsLeft <= 0) return;
    haptic.tap();
    canvasRef.current?.revealSpot(round.spots[spotsUsed]);
    setSpotsUsed(spotsUsed + 1);
  }

  return (
    <VisualStage
      question={t("flagscratch.prompt")}
      picture={(
        <motion.div
          className="relative overflow-hidden rounded-xl bg-muted shadow-[0_14px_34px_-14px_oklch(0.2_0.03_255/.6)] ring-1 ring-black/10 dark:ring-white/10"
          style={{ aspectRatio: String(round.ratio), width: `min(100cqw, calc((100cqh - 14px) * ${round.ratio}), 34rem)` }}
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
      )}
      below={(
        <div className={cn("mx-auto flex w-full max-w-[34rem] items-center justify-between gap-3 transition-opacity", answered && "pointer-events-none opacity-0")} aria-hidden={answered}>
          <p className="min-w-0 text-sm leading-snug" aria-live="polite" aria-atomic="true">
            {!handlers.practice && <><strong className="font-display text-lg font-bold tabular-nums text-primary">{formatNumber(scratchScore(coverage, true, handlers.difficulty), locale)}</strong> <span className="text-muted-foreground">{de ? "Punkte möglich" : "points possible"}</span></>}
            <span className={cn("block text-xs text-muted-foreground", handlers.practice && "text-sm")}>{untouched && handlers.mode === "choice" ? (de ? "Rubbel zuerst ein Stück frei." : "Scratch off a little first.") : t("flagscratch.revealed", { n: displayPercent(shownCoverage) })}</span>
          </p>
          <Button variant="secondary" onClick={revealSpot} disabled={answered || spotsLeft <= 0} className="shrink-0">
            <CircleDot className="h-4 w-4" aria-hidden />{t(spotsLeft > 0 ? "flagscratch.revealSpot" : "flagscratch.noSpots")}
          </Button>
        </div>
      )}
    >
      <AnswerPanel mode={handlers.mode} options={round.options.map((country) => ({ id: country.cca3, label: countryName(country, locale), flag: country.flag }))}
        correctId={round.answer.cca3} accepted={countryAccepted(round.answer)} answered={answered} waiting={untouched} onAnswer={answer} />
      {final && (
        <RoundFeedback session={session} practice={handlers.practice} answerLabel={name} flag={round.answer.flag} place={round.answer} onNext={onNext}
          picked={picked ? { label: countryName(picked, locale), flag: picked.flag } : session.answer?.picked && handlers.mode === "type" ? { label: session.answer.picked } : undefined}>
          <p>{t(final.correct ? "flagscratch.feedbackRevealed" : "flagscratch.feedbackRevealedWrong", { n: displayPercent(final.revealed) })}</p>
          {policyNote && <p>{policyNote}</p>}
        </RoundFeedback>
      )}
    </VisualStage>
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
  const all = useMemo(() => buildScratchRun(handlers.difficulty, seed), [handlers.difficulty, seed]);
  const rounds = usePracticeRounds(all, (round) => round.answer.cca3);
  const hits = useMemo(() => rounds.map((round) => round.answer.cca3), [rounds]);
  const outcomes = useRef<ScratchOutcome[]>([]);
  const session = useVisualSession({
    ...handlers, total: rounds.length, hits,
    describe: (index) => ({
      key: rounds[index].answer.cca3, answer: countryName(rounds[index].answer, locale), flag: rounds[index].answer.flag,
      subject: outcomes.current[index] ? t("flagscratch.summaryRevealed", { n: displayPercent(outcomes.current[index].revealed) }) : undefined,
    }),
  });
  const round = rounds[session.index];

  function finishRun() {
    const results = outcomes.current, correct = results.filter((outcome) => outcome.correct).length, score = session.stats.score;
    const difficultyLabel = t(`difficulty.${handlers.difficulty}`), gameName = t("games.flag-scratch.name");
    const header = daily ? `GeoNerds ${gameName} #${puzzleNumber} (${difficultyLabel})` : `GeoNerds ${gameName} (${difficultyLabel})`;
    const share = scratchShareText(header, results, t("flagscratch.shareTotal", { correct, total: rounds.length, score: formatNumber(score, locale) }));
    if (daily && !handlers.practice) writeDailyRecord(GAME_ID, handlers.difficulty, { solved: correct >= 3, score, share, at: Date.now() }, new Date(startedAt));
    session.finish({ share, daily });
  }

  return (
    <VisualGameFrame gameId={GAME_ID} session={session} handlers={handlers} keep={!daily}>
      {round && <ScratchRoundView
        key={`${session.index}:${round.answer.cca3}`}
        round={round}
        session={session}
        handlers={handlers}
        onNext={() => { if (session.index + 1 >= rounds.length) finishRun(); else session.next(); }}
        onOutcome={(outcome) => { outcomes.current[session.index] ??= outcome; }}
      />}
    </VisualGameFrame>
  );
}
