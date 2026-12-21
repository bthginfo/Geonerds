"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Reorder } from "framer-motion";
import { ArrowRight, ArrowUp, ArrowDown, Check, GripVertical } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { poolForDifficulty, countryName } from "@/data/countries";
import { FlagImage } from "@/components/flag-image";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { BASE_POINTS, DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { formatNumber, cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { FinishEarly } from "@/games/finish-early";
import { haptic } from "@/lib/haptics";
import { GameLoadState } from "@/games/load-state";
import { createSeededRandom } from "@/lib/random";
import { generateRankingRounds, rankingValue as mval, type RankingMetric as Metric } from "./generator";

const PER_ROUND_BUDGET_MS = 16000;

function fmt(v: number, m: Metric, locale: string): string {
  const loc = locale === "de" ? "de-DE" : "en-US";
  if (m === "gdp")
    return new Intl.NumberFormat(loc, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(v);
  if (m === "area") return `${formatNumber(v, locale)} km²`;
  if (m === "density") return `${formatNumber(v, locale)}/km²`;
  return formatNumber(v, locale);
}

export function RankingGame({ difficulty, roundCount, timed, scope, practice, seed, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();

  const rounds = useMemo(() => {
    const base = poolForDifficulty(difficulty).filter((country) => !scope || country.region === scope);
    return generateRankingRounds(base, difficulty, roundCount || 10, seed ? createSeededRandom(seed) : Math.random);
  }, [difficulty, roundCount, scope, seed]);

  const total = rounds.length;
  const budget = total * PER_ROUND_BUDGET_MS;

  const [idx, setIdx] = useState(0);
  const [arrangement, setArrangement] = useState<Country[]>(() => rounds[0]?.items ?? []);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lastEarned, setLastEarned] = useState(0);
  const [timeLeft, setTimeLeft] = useState(budget);

  const startRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const answeredRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const answerLockRef = useRef(false);
  const nextLockRef = useRef(false);
  const hitsRef = useRef<string[]>([]);

  useEffect(() => { nextLockRef.current = false; }, [idx]);

  const round = rounds[idx];

  function doFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      total: answeredRef.current > 0 ? answeredRef.current : total,
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode: "rank",
      countryHits: hitsRef.current,
    });
  }

  useEffect(() => {
    if (!timed) return;
    const id = setInterval(() => {
      const left = budget - (Date.now() - startRef.current);
      if (left <= 0) {
        clearInterval(id);
        setTimeLeft(0);
        doFinish();
      } else setTimeLeft(left);
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed]);

  if (!round) return <GameLoadState onExit={onExit} empty />;

  function submit() {
    if (finishedRef.current || answerLockRef.current || answered) return;
    answerLockRef.current = true;
    setAnswered(true);
    answeredRef.current += 1;
    let correctSpots = 0;
    arrangement.forEach((c, i) => {
      if (c.cca3 === round.sorted[i].cca3) correctSpots++;
    });
    const perfect = correctSpots === round.items.length;
    const earned = Math.round(
      (correctSpots / round.items.length) * BASE_POINTS * DIFFICULTY_MULTIPLIER[difficulty]
    );
    scoreRef.current += earned;
    setLastEarned(earned);
    setScore((s) => s + earned);
    if (perfect) {
      hitsRef.current.push(...round.items.map((country) => country.cca3));
      sound.correct();
      haptic.success();
      correctRef.current += 1;
      const ns = streak + 1;
      bestRef.current = Math.max(bestRef.current, ns);
      setStreak(ns);
    } else {
      sound.wrong();
      haptic.error();
      setStreak(0);
    }
  }

  function next() {
    if (finishedRef.current || nextLockRef.current || !answered) return;
    nextLockRef.current = true;
    if (idx + 1 >= total) {
      doFinish();
      return;
    }
    const ni = idx + 1;
    setIdx(ni);
    setArrangement(rounds[ni].items);
    answerLockRef.current = false;
    setAnswered(false);
  }

  function moveItem(index: number, direction: -1 | 1) {
    if (finishedRef.current || answerLockRef.current) return;
    const destination = index + direction;
    if (destination < 0 || destination >= arrangement.length) return;
    const reordered = [...arrangement];
    [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
    setArrangement(reordered);
  }

  // The direction flips between rounds; end labels make that impossible to miss.
  const [topLabel, bottomLabel] = endLabels(round.metric, round.dir, locale);
  const correctSpots = arrangement.filter((c, i) => c.cca3 === round.sorted[i].cca3).length;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.ranking.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 10000} /> : <RoundPill current={idx + 1} total={total} />}
      </GameTopBar>

      <div className="mx-auto w-full max-w-md px-4 pt-3">
        <ProgressBar value={(idx + Number(answered)) / total} />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4">
        <div className="text-center">
          <h1 className="text-xl font-bold">{t(`hl.metric.${round.metric}`)}</h1>
          <p className="text-sm text-muted-foreground">{locale === "de" ? "Ziehe die Länder oder nutze die Pfeile." : "Drag the countries or use the arrows."}</p>
        </div>

        <EndLabel className="mt-4">{topLabel}</EndLabel>
        <Reorder.Group axis="y" values={arrangement} onReorder={setArrangement} className="my-1.5 space-y-2">
          {arrangement.map((c, i) => {
            const correctRank = round.sorted.findIndex((s) => s.cca3 === c.cca3);
            const isRight = answered && i === correctRank;
            return (
              <Reorder.Item
                key={c.cca3}
                value={c}
                dragListener={!answered}
                className={cn(
                  "flex min-w-0 select-none items-center gap-2 rounded-xl border-2 bg-card px-3 py-2 sm:gap-3 min-h-15",
                  !answered && "cursor-grab border-border active:cursor-grabbing",
                  answered && isRight && "border-success bg-success/15",
                  answered && !isRight && "border-danger bg-danger/15"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                    answered ? (isRight ? "bg-success text-white" : "bg-danger text-white") : "bg-primary text-primary-foreground"
                  )}
                >
                  {i + 1}
                </span>
                <FlagImage code={c.flag} alt="" rounded={false} className="w-8 shrink-0 rounded-[3px]" />
                <span className="min-w-0 flex-1 break-words text-sm font-semibold sm:text-base">{countryName(c, locale)}</span>
                {answered ? (
                  <span className="text-right text-xs tabular-nums text-muted-foreground"><span className="block font-bold">#{correctRank + 1}</span>{fmt(mval(c, round.metric), round.metric, locale)}</span>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" disabled={i === 0} onPointerDown={(event) => event.stopPropagation()} onClick={() => moveItem(i, -1)} aria-label={`${countryName(c, locale)}: ${locale === "de" ? "nach oben" : "move up"}`} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-25"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" disabled={i === arrangement.length - 1} onPointerDown={(event) => event.stopPropagation()} onClick={() => moveItem(i, 1)} aria-label={`${countryName(c, locale)}: ${locale === "de" ? "nach unten" : "move down"}`} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-25"><ArrowDown className="h-4 w-4" /></button>
                    <GripVertical className="hidden h-4 w-4 text-muted-foreground sm:block" aria-hidden="true" />
                  </div>
                )}
              </Reorder.Item>
            );
          })}
        </Reorder.Group>

        <EndLabel>{bottomLabel}</EndLabel>

        <div className="sticky bottom-0 mt-auto space-y-2 bg-background/95 pb-4 pt-4 backdrop-blur-sm">
          {!answered ? (
            <Button className="h-auto min-h-12 w-full gap-2" onClick={submit}>
              <Check className="h-5 w-5" aria-hidden />
              {t("ranking.submit")}
            </Button>
          ) : (
            <>
              <p role="status" className={cn("rounded-xl p-3 text-center text-sm font-semibold", correctSpots === round.items.length ? "bg-success/10 text-success" : "bg-muted text-foreground")}>
                {t("ranking.correctSpots", { n: correctSpots, total: round.items.length })}
                {!practice && lastEarned > 0 && ` · +${lastEarned}`}
              </p>
              <Button onClick={next} className="h-auto min-h-12 w-full gap-1.5">
                {idx + 1 >= total ? (locale === "de" ? "Ergebnis" : "Results") : t("common.next")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
              <FinishEarly done={idx + 1} total={total} practice={practice} onFinish={doFinish} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function EndLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-center text-sm font-semibold text-primary", className)}>{children}</p>;
}

/** What belongs at the top and bottom of the list, in words that fit the statistic. */
function endLabels(metric: Metric, dir: "asc" | "desc", locale: string): [string, string] {
  const words: Record<Metric, { en: [string, string]; de: [string, string] }> = {
    population: { en: ["Most people", "Fewest people"], de: ["Meiste Einwohner", "Wenigste Einwohner"] },
    area: { en: ["Largest", "Smallest"], de: ["Größtes Land", "Kleinstes Land"] },
    gdp: { en: ["Biggest economy", "Smallest economy"], de: ["Größte Wirtschaft", "Kleinste Wirtschaft"] },
    density: { en: ["Most crowded", "Least crowded"], de: ["Am dichtesten besiedelt", "Am dünnsten besiedelt"] },
    neighbors: { en: ["Most neighbours", "Fewest neighbours"], de: ["Meiste Nachbarn", "Wenigste Nachbarn"] },
  };
  const [high, low] = words[metric][locale === "de" ? "de" : "en"];
  const [top, bottom] = dir === "desc" ? [high, low] : [low, high];
  return [`▲ ${top}`, `▼ ${bottom}`];
}
