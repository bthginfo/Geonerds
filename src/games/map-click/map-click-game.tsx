"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, SkipForward, ArrowRight } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { WorldMap, type MapDot, type MapRegion } from "@/components/map/world-map";
import { FlagImage } from "@/components/flag-image";
import { GameTopBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Compass } from "@/components/map/compass";
import { COUNTRIES, getCountryByCcn3, countryName } from "@/data/countries";
import { pickQuestions } from "@/games/round-utils";
import { featuresByCcn3 } from "@/lib/geo";
import { scoreForAnswer } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { useT } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/haptics";
import { haversineKm } from "@/lib/utils";
import { GameLoadState } from "@/games/load-state";
import { createSeededRandom } from "@/lib/random";
import { mapClickPool } from "./pool";

const DOT_THRESHOLD_KM2 = 25_000;
const MAX_WRONG = 3;
const WRONG_PENALTY = 25;
const TIME_PER_TARGET_MS = 12_000;

const flagByCcn3Map = new Map(COUNTRIES.filter((c) => c.ccn3).map((c) => [String(c.ccn3), c.flag]));

// Tiny states rendered as clickable dots so they're findable.
const DOTS: MapDot[] = COUNTRIES.filter(
  (c) => c.ccn3 && c.latlng && c.area > 0 && c.area < DOT_THRESHOLD_KM2
).map((c) => ({ ccn3: String(c.ccn3), lat: c.latlng![0], lng: c.latlng![1], flag: c.flag }));
/** Start views per region, so a phone does not open on a 40-pixel Europe. */
const REGION_VIEW: Record<string, MapRegion> = {
  Africa: { west: -20, south: -36, east: 54, north: 38 },
  Americas: { west: -135, south: -56, east: -34, north: 62 },
  Asia: { west: 26, south: -11, east: 146, north: 55 },
  Europe: { west: -24, south: 34, east: 48, north: 70 },
  // Centred on the Pacific: Samoa and Tonga lie across the date line from Fiji.
  Oceania: { west: 112, south: -48, east: -168, north: 20, centerLng: 165 },
};
const flagFor = (ccn3: string) => flagByCcn3Map.get(ccn3);
const OVERLAY_PX = 84;

const DOT_SET = new Set(DOTS.map((d) => d.ccn3));

export function MapClickGame({ difficulty, roundCount, timed, variant, scope, seed, practice, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const region = scope || (variant && variant !== "world" ? variant : undefined);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [targets, setTargets] = useState<Country[]>([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [found, setFound] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<{ ccn3: string; ok: boolean } | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [proximity, setProximity] = useState<"hot" | "warm" | "cold" | null>(null);
  const [wrongPick, setWrongPick] = useState<Country | null>(null);
  const [outcome, setOutcome] = useState<"correct" | "revealed" | null>(null);

  const startRef = useRef(Date.now());
  const qStartRef = useRef(Date.now());
  const lockRef = useRef(false);
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const answeredRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const hitsRef = useRef<string[]>([]);
  const wrongCountRef = useRef(0);
  const pendingRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const nextLockRef = useRef(false);
  useEffect(() => { nextLockRef.current = false; }, [idx]);

  function later(callback: () => void, delay: number) {
    const timer = setTimeout(() => {
      pendingRef.current.delete(timer);
      if (!finishedRef.current) callback();
    }, delay);
    pendingRef.current.add(timer);
  }
  useEffect(() => () => { pendingRef.current.forEach(clearTimeout); }, []);

  useEffect(() => {
    let active = true;
    featuresByCcn3("50m").then((feats) => {
      if (!active) return;
      const pool = mapClickPool(difficulty, region, (c) => feats.has(String(c.ccn3)) || DOT_SET.has(String(c.ccn3)));
      const count = roundCount === 0 ? pool.length : roundCount;
      const picked = pickQuestions(pool, count, seed ? createSeededRandom(seed) : Math.random);
      const startedAt = Date.now();
      startRef.current = startedAt;
      qStartRef.current = startedAt;
      setTargets(picked);
      setTimeLeft(picked.length * TIME_PER_TARGET_MS);
      setReady(true);
    }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [difficulty, roundCount, region, seed]);

  const target = targets[idx];

  // Optional overall countdown.
  useEffect(() => {
    if (!timed || !ready) return;
    const budget = targets.length * TIME_PER_TARGET_MS;
    const id = setInterval(() => {
      const left = budget - (Date.now() - startRef.current);
      if (left <= 0) {
        clearInterval(id);
        setTimeLeft(0);
        finishGame();
      } else {
        setTimeLeft(left);
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, ready]);

  function finishGame() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    lockRef.current = true;
    pendingRef.current.forEach(clearTimeout);
    pendingRef.current.clear();
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      total: answeredRef.current > 0 ? answeredRef.current : targets.length,
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode: "map",
      countryHits: hitsRef.current,
    });
  }

  function advance() {
    if (finishedRef.current || !outcome || nextLockRef.current) return;
    nextLockRef.current = true;
    pendingRef.current.forEach(clearTimeout);
    pendingRef.current.clear();
    setFlash(null);
    if (idx + 1 >= targets.length) {
      finishGame();
      return;
    }
    setIdx(idx + 1);
    setWrongCount(0);
    wrongCountRef.current = 0;
    setProximity(null);
    setWrongPick(null);
    setOutcome(null);
    // The next country can be anywhere: go back to the start view.
    setResetSignal((s) => s + 1);
    qStartRef.current = Date.now();
    lockRef.current = false;
  }

  function reveal(ccn3: string, ok: boolean) {
    if (finishedRef.current) return;
    answeredRef.current += 1;
    setOutcome(ok ? "correct" : "revealed");
    setFlash(ok ? { ccn3, ok } : null);
    if (ok) setFound((f) => new Set(f).add(ccn3));
  }

  function skip() {
    if (finishedRef.current || lockRef.current || !target) return;
    lockRef.current = true;
    sound.wrong();
    haptic.error();
    setStreak(0);
    reveal(String(target.ccn3), false);
  }

  function handlePick(ccn3: string) {
    if (finishedRef.current || lockRef.current || !target) return;
    if (ccn3 === String(target.ccn3)) {
      lockRef.current = true;
      sound.correct();
      haptic.success();
      if (target.cca3) hitsRef.current.push(target.cca3);
      const timeMs = Date.now() - qStartRef.current;
      const earned = scoreForAnswer({ correct: true, difficulty, timed, timeMs, timeLimitMs: TIME_PER_TARGET_MS });
      scoreRef.current += earned;
      setScore((s) => s + earned);
      correctRef.current += 1;
      const ns = streak + 1;
      bestRef.current = Math.max(bestRef.current, ns);
      setStreak(ns);
      reveal(ccn3, true);
    } else {
      sound.wrong();
      haptic.error();
      setStreak(0);
      setFlash({ ccn3, ok: false });
      later(() => setFlash((cur) => (cur?.ccn3 === ccn3 ? null : cur)), 450);
      const picked = getCountryByCcn3(ccn3);
      setWrongPick(picked ?? null);
      if (picked?.latlng && target.latlng) {
        const distance = haversineKm(
          [picked.latlng[1], picked.latlng[0]],
          [target.latlng[1], target.latlng[0]]
        );
        setProximity(distance < 900 ? "hot" : distance < 2600 ? "warm" : "cold");
      }
      // Practice: no penalty, unlimited tries, keep trying until you find it.
      if (practice) return;
      scoreRef.current = Math.max(0, scoreRef.current - WRONG_PENALTY);
      setScore((s) => Math.max(0, s - WRONG_PENALTY));
      const nextWrong = ++wrongCountRef.current;
      setWrongCount(nextWrong);
      if (nextWrong >= MAX_WRONG) {
        lockRef.current = true;
        later(() => reveal(String(target.ccn3), false), 250);
      }
    }
  }

  // The answer always gets its flag; amber marks a country that was not found.
  const missed = outcome === "revealed" && target ? String(target.ccn3) : null;
  const shown = useMemo(() => (missed ? new Set(found).add(missed) : found), [found, missed]);
  const getFill = useMemo(() => (missed ? (ccn3: string) => (ccn3 === missed ? "fill-amber-400/80" : undefined) : undefined), [missed]);

  if (loadFailed || !ready || !target) return <GameLoadState onExit={onExit} failed={loadFailed} empty={ready && !target} />;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.map-click.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 10000} /> : <RoundPill current={idx + 1} total={targets.length} />}
      </GameTopBar>

      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-3 px-4 py-3">
        <FlagImage code={target.flag} alt="" hideText className="aspect-[4/3] w-12 shadow" />
        <div className="min-w-0 flex-1 basis-32">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">
            {t("mapclick.found", { count: found.size, total: targets.length })}
            {!practice && <> · {t("mapclick.triesLeft", { n: MAX_WRONG - wrongCount })}</>}
          </div>
          <div className="text-lg font-bold leading-snug">
            {t("mapclick.prompt", { country: countryName(target, locale) })}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={t("mapclick.skip")} disabled={outcome !== null} onClick={skip}>
            <SkipForward className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("mapclick.reset")}
            onClick={() => setResetSignal((s) => s + 1)}
          >
            <RotateCcw className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <div className="mx-auto flex h-9 w-full max-w-3xl items-center gap-2 px-4 pb-2" role="status" aria-live="polite">
        {!practice && (
          <div className="flex shrink-0 gap-1" aria-hidden="true">
            {Array.from({ length: MAX_WRONG }).map((_, index) => (
              <span key={index} className={`h-1.5 w-6 rounded-full transition-colors ${index < MAX_WRONG - wrongCount ? "bg-primary" : "bg-danger/30"}`} />
            ))}
          </div>
        )}
        {wrongPick && !outcome && (
          <span className={`ml-auto min-w-0 truncate rounded-lg px-2.5 py-1 text-xs font-bold ${proximity === "hot" ? "bg-orange-500/15 text-orange-800 dark:text-orange-300" : proximity === "warm" ? "bg-warning/15 text-amber-800 dark:text-warning" : "bg-sky-500/15 text-sky-800 dark:text-sky-300"}`}>
            {locale === "de" ? "Das ist" : "That’s"} {countryName(wrongPick, locale)}{proximity && <> · {t(`mapclick.proximity.${proximity}`)}</>}
          </span>
        )}
      </div>

      <div className="relative min-h-[260px] flex-1 overflow-hidden bg-sky-50 dark:bg-slate-900/40">
        <WorldMap
          onPick={outcome ? undefined : handlePick}
          found={shown}
          flashCcn3={flash?.ccn3 ?? null}
          flashOk={flash?.ok}
          flagByCcn3={flagFor}
          getFill={getFill}
          dots={DOTS}
          region={region ? REGION_VIEW[region] : undefined}
          focusCcn3={missed}
          bottomInset={OVERLAY_PX}
          resetSignal={resetSignal}
        />
        <Compass />
        {outcome && (
          <div className="absolute bottom-3 left-3 right-[68px] z-10 flex max-w-md items-center gap-2 rounded-xl border border-border bg-card p-2 pl-3 shadow-lg">
            <p role="status" className={`min-w-0 flex-1 text-xs font-semibold leading-snug ${outcome === "correct" ? "text-success" : "text-foreground"}`}>
              {outcome === "correct" ? t("common.correct") : t("refresh.map.revealed")}
            </p>
            <Button onClick={advance} className="h-auto min-h-11 shrink-0 gap-2 px-4 py-2">
              {idx + 1 >= targets.length ? (locale === "de" ? "Ergebnis" : "Results") : t("common.next")}<ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
