"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ChevronUp, ChevronDown, Check, X, ArrowRight } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { COUNTRIES, countryName } from "@/data/countries";
import { FlagImage } from "@/components/flag-image";
import { GameTopBar, ScorePill, StreakPill, LivesPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { scoreForAnswer } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { landNeighbourCount } from "@/games/round-utils";
import { useT } from "@/i18n/I18nProvider";
import { pickOne, formatNumber, cn } from "@/lib/utils";

type Metric = "population" | "area" | "density" | "gdp" | "neighbors";
const METRIC_DECK: Metric[] = [
  "population",
  "area",
  "density",
  "gdp",
  "population",
  "area",
  "density",
  "gdp",
  "neighbors",
];
const MAX_LIVES = 3;

function metricValue(c: Country, m: Metric): number {
  switch (m) {
    case "population":
      return c.population;
    case "area":
      return c.area;
    case "density":
      return c.area > 0 ? c.population / c.area : 0;
    case "gdp":
      return c.gdp ?? 0;
    case "neighbors":
      return landNeighbourCount(c);
  }
}

function metricPool(m: Metric): Country[] {
  return COUNTRIES.filter((c) => {
    if (m === "gdp") return (c.gdp ?? 0) > 0;
    if (m === "density") return c.area > 0 && c.population > 0;
    if (m === "neighbors") return c.borders.length > 0;
    return metricValue(c, m) > 0;
  });
}

function formatMetric(value: number, m: Metric, locale: string): string {
  const loc = locale === "de" ? "de-DE" : "en-US";
  if (m === "gdp") {
    return new Intl.NumberFormat(loc, {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
  if (m === "area") return `${formatNumber(value, locale)} km²`;
  if (m === "density") return `${formatNumber(value, locale)}/km²`;
  return formatNumber(value, locale);
}

interface Pair {
  a: Country;
  b: Country;
  metric: Metric;
}

/** Closer than this and even an expert can only guess (and rounded values may look identical). */
const MIN_RATIO = 1.15;

function clearlyDifferent(a: number, b: number, metric: Metric): boolean {
  if (metric === "neighbors") return a !== b;
  return Math.max(a, b) / Math.min(a, b) >= MIN_RATIO;
}

/** The challenger becomes the next reference; recently seen countries stay out while the pool allows. */
function nextPair(prev?: Country, recent: readonly string[] = []): Pair {
  const metric = pickOne<Metric>(METRIC_DECK);
  const pool = metricPool(metric);
  const a = prev && pool.includes(prev) ? prev : pickOne(pool);
  const valid = pool.filter((country) => country.cca3 !== a.cca3 && clearlyDifferent(metricValue(country, metric), metricValue(a, metric), metric));
  const fresh = valid.filter((country) => !recent.includes(country.cca3));
  return { a, b: pickOne(fresh.length ? fresh : valid), metric };
}

export function HigherLowerGame({ practice, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const [pair, setPair] = useState<Pair>(() => nextPair());
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [total, setTotal] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [lastCorrect, setLastCorrect] = useState(false);
  const startRef = useRef(Date.now());
  const advanceLockRef = useRef(false);
  const finishedRef = useRef(false);
  const hitsRef = useRef<string[]>([]);
  const answerLockRef = useRef(false);
  const recentRef = useRef<string[]>([]);

  useEffect(() => { advanceLockRef.current = false; }, [pair]);

  const aVal = metricValue(pair.a, pair.metric);
  const bVal = metricValue(pair.b, pair.metric);

  function guess(higher: boolean) {
    if (revealed || answerLockRef.current || finishedRef.current) return;
    answerLockRef.current = true;
    const isHigher = bVal > aVal;
    const isCorrect = higher === isHigher;
    setRevealed(true);
    setLastCorrect(isCorrect);
    setTotal((x) => x + 1);

    if (isCorrect) {
      sound.correct();
      haptic.success();
      hitsRef.current.push(pair.b.cca3);
      const earned = scoreForAnswer({ correct: true, difficulty: "medium" });
      setScore((s) => s + earned);
      setCorrect((c) => c + 1);
      setStreak((s) => {
        const ns = s + 1;
        setBestStreak((b) => Math.max(b, ns));
        return ns;
      });
    } else {
      sound.wrong();
      haptic.error();
      setStreak(0);
      if (!practice) setLives((l) => l - 1);
    }

  }

  function next() {
    if (!revealed || advanceLockRef.current || finishedRef.current) return;
    advanceLockRef.current = true;
      if (lives <= 0) {
        finishedRef.current = true;
        onFinish({
          score,
          correct,
          total,
          bestStreak,
          durationMs: Date.now() - startRef.current,
          mode: "endless",
          countryHits: hitsRef.current,
        });
        return;
      }
      recentRef.current = [...recentRef.current, pair.a.cca3, pair.b.cca3].slice(-40);
      setPair(nextPair(pair.b, recentRef.current));
      setRevealed(false);
      answerLockRef.current = false;
  }

  const metricLabel = t(`hl.metric.${pair.metric}`);

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.higher-lower.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {!practice && <LivesPill lives={lives} max={MAX_LIVES} />}
      </GameTopBar>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4">
        <h1 className="text-center text-xl font-bold">{metricLabel}</h1>
        <p className="mb-3 text-center text-sm text-muted-foreground">
          {locale === "de"
            ? <>Liegt <strong className="text-foreground">{countryName(pair.b, locale)}</strong> höher oder tiefer?</>
            : <>Is <strong className="text-foreground">{countryName(pair.b, locale)}</strong> higher or lower?</>}
        </p>
        <div className="grid flex-1 grid-rows-2 gap-3 max-h-[32rem]">
          <CountryPanel country={pair.a} locale={locale}>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-primary">{formatMetric(aVal, pair.metric, locale)}</p>
          </CountryPanel>
          <CountryPanel country={pair.b} locale={locale} challenger>
            {revealed ? (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn("mt-1 flex items-center gap-1.5 text-2xl font-extrabold tabular-nums", lastCorrect ? "text-success" : "text-danger")}
              >
                {lastCorrect ? <Check className="h-5 w-5" aria-hidden /> : <X className="h-5 w-5" aria-hidden />}
                {formatMetric(bVal, pair.metric, locale)}
              </motion.p>
            ) : <p className="mt-1 text-2xl font-extrabold text-muted-foreground" aria-hidden>?</p>}
          </CountryPanel>
        </div>
        {/* Same place before and after the guess, so the thumb never has to move. */}
        <div className="sticky bottom-0 mt-auto bg-background/95 pb-4 pt-3 backdrop-blur-sm">
          <p role="status" className={cn("mb-2 min-h-6 text-center text-sm font-semibold", lastCorrect ? "text-success" : "text-danger")}>
            {revealed && (lastCorrect ? t("common.correct") : t("common.wrong"))}
          </p>
          {revealed ? (
            <Button onClick={next} className="h-14 w-full gap-2">{lives <= 0 ? (locale === "de" ? "Ergebnis ansehen" : "View results") : t("common.next")}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" className="h-14 min-w-0 gap-1 px-2" onClick={() => guess(true)}><ChevronUp className="h-5 w-5" aria-hidden />{t("hl.higher")}</Button>
              <Button size="lg" className="h-14 min-w-0 gap-1 px-2" onClick={() => guess(false)}><ChevronDown className="h-5 w-5" aria-hidden />{t("hl.lower")}</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CountryPanel({ country, locale, challenger = false, children }: {
  country: Country;
  locale: "en" | "de";
  challenger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-h-36 flex-col items-center justify-center rounded-2xl border border-border p-4 text-center", challenger ? "bg-card" : "bg-muted/40")}>
      <FlagImage code={country.flag} alt="" className="w-20 shadow" />
      <p className="mt-2 text-lg font-bold">{countryName(country, locale)}</p>
      {children}
    </div>
  );
}
