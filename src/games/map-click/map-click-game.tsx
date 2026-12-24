"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, SkipForward } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { WorldMap, type MapDot, type MapRegion } from "@/components/map/world-map";
import { REGION_VIEW } from "@/components/map/regions";
import { FlagImage } from "@/components/flag-image";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { ReviewItem } from "@/components/game/review";
import { MapDock, MAP_DOCK_PX } from "@/components/map/map-dock";
import { Compass } from "@/components/map/compass";
import { COUNTRIES, getCountryByCcn3, countryName } from "@/data/countries";
import { pickQuestions } from "@/games/round-utils";
import { featuresByCcn3 } from "@/lib/geo";
import { scoreForAnswer } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { useT } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/haptics";
import { cn, haversineKm } from "@/lib/utils";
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
const flagFor = (ccn3: string) => flagByCcn3Map.get(ccn3);
/** A right pick needs no button: its flag stays on the map while the next country comes up. */
const NEXT_MS = 1100;

const DOT_SET = new Set(DOTS.map((d) => d.ccn3));

export function MapClickGame({ difficulty, roundCount, timed, variant, scope, seed, recent, practice, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const region = scope || (variant && variant !== "world" ? variant : undefined);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [allTargets, setAllTargets] = useState<Country[]>([]);
  const targets = usePracticeRounds(allTargets, (country) => country.cca3);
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
  const reviewRef = useRef<ReviewItem[]>([]);
  const [marks, setMarks] = useState<{ flag: string; name: string; good: boolean }[]>([]);
  const wrongCountRef = useRef(0);
  const wrongPicksRef = useRef<Country[]>([]);
  const advanceRef = useRef<() => void>(() => undefined);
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
      const picked = pickQuestions(pool, count, seed ? createSeededRandom(seed) : Math.random, recent);
      const startedAt = Date.now();
      startRef.current = startedAt;
      qStartRef.current = startedAt;
      setAllTargets(picked);
      setTimeLeft(picked.length * TIME_PER_TARGET_MS);
      setReady(true);
    }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [difficulty, roundCount, region, seed, recent]);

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
      marks: reviewRef.current.map((item) => item.good),
      review: reviewRef.current,
    });
  }

  function advance() {
    if (finishedRef.current || !lockRef.current || nextLockRef.current) return;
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
    const country = getCountryByCcn3(ccn3), last = wrongPicksRef.current.at(-1);
    if (country) {
      reviewRef.current.push({ key: country.cca3, good: ok, answer: countryName(country, locale), flag: country.flag, picked: !ok && last ? countryName(last, locale) : undefined });
      setMarks((all) => [...all, { flag: country.flag, name: countryName(country, locale), good: ok }]);
    }
    wrongPicksRef.current = [];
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
      later(() => advanceRef.current(), NEXT_MS);
    } else {
      sound.wrong();
      haptic.error();
      setStreak(0);
      setFlash({ ccn3, ok: false });
      later(() => setFlash((cur) => (cur?.ccn3 === ccn3 ? null : cur)), 450);
      const picked = getCountryByCcn3(ccn3);
      setWrongPick(picked ?? null);
      if (picked) wrongPicksRef.current.push(picked);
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

  useEffect(() => { advanceRef.current = advance; });

  // The answer always gets its flag; amber marks a country that was not found.
  const missed = outcome === "revealed" && target ? String(target.ccn3) : null;
  const shown = useMemo(() => (missed ? new Set(found).add(missed) : found), [found, missed]);
  const getFill = useMemo(() => (missed ? (ccn3: string) => (ccn3 === missed ? "fill-amber-400/80" : undefined) : undefined), [missed]);

  if (loadFailed || !ready || !target) return <GameLoadState onExit={onExit} failed={loadFailed} empty={ready && !target} />;

  const last = idx + 1 >= targets.length;
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t("games.map-click.name")} onExit={onExit}
        leave={{ done: marks.length, total: targets.length, practice, challenge, onFinish: finishGame }}
      >
        <RoundPill current={idx + 1} total={targets.length} />
        {!practice && <StreakPill value={streak} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 10000} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={marks.length / targets.length} />

      <div className="map-stage">
        <div className="area-head">
          <div key={target.cca3} className="prompt-in mx-auto flex max-w-3xl items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
            <FlagImage code={target.flag} alt="" className="w-15 shrink-0 shadow-md lg:w-44 lg:rounded-xl" />
            <div className="min-w-0 flex-1">
              <h2 className="text-balance font-display text-[26px] font-bold leading-none lg:text-4xl">{countryName(target, locale)}</h2>
              <p className="mt-1 text-sm leading-tight text-muted-foreground">{de ? "Wo liegt das? Tippe auf die Karte." : "Where is it? Tap the map."}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1 lg:w-full lg:justify-between">
              {!practice && (
                <span className="flex items-center gap-1 px-1" role="img" aria-label={t("mapclick.triesLeft", { n: MAX_WRONG - wrongCount })}>
                  {Array.from({ length: MAX_WRONG }).map((_, index) => <span key={index} className={cn("h-2.5 w-2.5 rounded-full transition-colors", index < MAX_WRONG - wrongCount ? "bg-primary" : "bg-danger/35")} />)}
                </span>
              )}
              <Button variant="ghost" size="icon" title={t("mapclick.skip")} aria-label={t("mapclick.skip")} disabled={outcome !== null} onClick={skip}><SkipForward className="h-5 w-5" aria-hidden /></Button>
            </div>
          </div>
        </div>

        <div className="area-map map-sea">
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
            bottomInset={outcome === "revealed" ? MAP_DOCK_PX : 0}
            resetSignal={resetSignal}
          />
          <Compass />
          <Button variant="secondary" size="icon" title={t("mapclick.reset")} aria-label={t("mapclick.reset")} onClick={() => setResetSignal((s) => s + 1)} className="absolute right-3 top-3 z-10 rounded-xl bg-card/90 shadow-md backdrop-blur"><RotateCcw className="h-4.5 w-4.5" aria-hidden /></Button>
          <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-14 top-3 z-10 flex justify-center">
            {outcome === "correct" ? (
              <span className="dock-in flex items-center gap-2 rounded-full bg-success px-4 py-2 font-display text-base font-bold text-white shadow-lg dark:text-emerald-950"><FlagImage code={target.flag} className="w-7 rounded-[3px]" />{countryName(target, locale)}</span>
            ) : wrongPick && !outcome && (
              <span key={marks.length + wrongCount} className={cn("animate-shake rounded-2xl px-3.5 py-2 text-center text-sm font-semibold leading-tight text-white shadow-lg", proximity === "hot" ? "bg-orange-700" : proximity === "warm" ? "bg-amber-700" : "bg-sky-800")}>
                {de ? "Das ist" : "That’s"} {countryName(wrongPick, locale)}{proximity && <span className="block text-xs font-medium opacity-90">{t(`mapclick.proximity.${proximity}`)}</span>}
              </span>
            )}
          </div>
          {outcome === "revealed" && (
            <MapDock>
              <AnswerDock
                key={target.cca3} good={false} title={de ? "Hier liegt es" : "Here it is"} answer={countryName(target, locale)} flag={target.flag}
                last={last} onNext={advance}
              />
            </MapDock>
          )}
        </div>

        <div className="area-panel hidden lg:block">
          {marks.length > 0 && (
            <>
              <p className="mb-2 text-sm font-semibold">{t("mapclick.found", { count: marks.filter((mark) => mark.good).length, total: targets.length })}</p>
              <ul className="flex flex-wrap gap-2">
                {marks.map((mark, index) => <li key={index} title={mark.name} className={cn("rounded-lg border-2 p-0.5", mark.good ? "border-success" : "border-amber-500")}><FlagImage code={mark.flag} alt={`${mark.name}: ${t(mark.good ? "common.correct" : "common.wrong")}`} className="w-10 rounded-[4px]" /></li>)}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
