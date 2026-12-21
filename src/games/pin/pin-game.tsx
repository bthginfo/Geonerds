"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Crosshair, ArrowRight, RotateCcw } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { PinMap } from "@/components/map/pin-map";
import { distanceToCountryKm, featuresByCcn3, type CountryFeature } from "@/lib/geo";
import { GameTopBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Compass } from "@/components/map/compass";
import { Button } from "@/components/ui/button";
import { getCountryByCca3, poolForDifficulty } from "@/data/countries";
import { placesForDifficulty } from "./places";
import { BASE_POINTS, DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { capitalLabel } from "@/games/aliases";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { haversineKm, formatNumber, sample, shuffle } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { GameLoadState } from "@/games/load-state";

const PER_ROUND_BUDGET_MS = 15000;
const MAX_DIST = 5000; // km at which points reach zero
const GOOD_DIST = 800; // km that counts toward a streak

interface Capital {
  code: string;
  en: string;
  lat: number;
  lng: number;
}

interface PinTarget {
  /** Both languages: switching mid-run must not deal new targets. */
  label: { en: string; de: string };
  lng: number;
  lat: number;
  /** For country targets — clicking anywhere inside this country counts as 0 km. */
  ccn3?: string | null;
  /** Country this target belongs to (country & capital targets) — feeds the collection. */
  cca3?: string;
}

/** German capital name where one exists; the map data only carries English names. */
function capitalName(capital: Capital): string {
  const country = getCountryByCca3(capital.code);
  const german = country && capitalLabel(country, "de");
  return german && german !== country.capital ? german : capital.en;
}

export function PinGame({ difficulty, roundCount, timed, practice, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const [features, setFeatures] = useState<Map<string, CountryFeature> | null>(null);
  const [capitals, setCapitals] = useState<Capital[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      featuresByCcn3("50m"),
      fetch("/geo/capitals.json").then((r): Promise<Capital[]> => { if (!r.ok) throw new Error("Capital data unavailable"); return r.json(); }),
    ]).then(([geometry, list]) => { if (active) { setFeatures(geometry); setCapitals(list); } })
      .catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, []);

  const targets = useMemo<PinTarget[]>(() => {
    if (!features || !capitals) return [];
    const pool = poolForDifficulty(difficulty);
    const poolCca3 = new Set(pool.map((c) => c.cca3));

    const countryPool: PinTarget[] = pool
      .filter((c): c is Country & { latlng: [number, number] } => !!c.latlng && !!c.ccn3 && features.has(String(c.ccn3)))
      .map((c) => ({ label: c.name, lng: c.latlng[1], lat: c.latlng[0], ccn3: String(c.ccn3), cca3: c.cca3 }));
    const capitalPool: PinTarget[] = capitals
      .filter((cap) => poolCca3.has(cap.code))
      .map((cap) => ({ label: { en: cap.en, de: capitalName(cap) }, lng: cap.lng, lat: cap.lat, cca3: cap.code }));
    const placePool: PinTarget[] = placesForDifficulty(difficulty).map((p) => ({ label: { en: p.en, de: p.de }, lng: p.lng, lat: p.lat }));

    if (roundCount === 0) return shuffle([...countryPool, ...capitalPool, ...placePool]);
    const count = roundCount;
    // Blend ~40% countries, ~30% capitals, ~30% cities/landmarks.
    const capCount = Math.min(capitalPool.length, Math.round(count * 0.3));
    const placeCount = Math.min(placePool.length, Math.round(count * 0.3));
    const caps = sample(capitalPool, capCount);
    const places = sample(placePool, placeCount);
    const countries = sample(countryPool, Math.max(0, count - caps.length - places.length));
    return shuffle([...countries, ...caps, ...places]);
  }, [difficulty, roundCount, features, capitals]);

  const total = targets.length;
  const budget = total * PER_ROUND_BUDGET_MS;

  const [idx, setIdx] = useState(0);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [distKm, setDistKm] = useState(0);
  const [earned, setEarned] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [timeLeft, setTimeLeft] = useState(budget);

  const startRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const answeredRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const hitsRef = useRef<string[]>([]);
  const answerLockRef = useRef(false);
  const nextLockRef = useRef(false);
  useEffect(() => { nextLockRef.current = false; }, [idx]);
  useEffect(() => { if (total) startRef.current = Date.now(); }, [total]);

  const target = targets[idx];
  const targetLngLat = target ? ([target.lng, target.lat] as [number, number]) : null;

  function doFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      total: answeredRef.current > 0 ? answeredRef.current : total,
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode: "pin",
      countryHits: hitsRef.current,
    });
  }

  useEffect(() => {
    if (!timed || !total || !features || !capitals) return;
    startRef.current = Date.now();
    setTimeLeft(budget);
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
  }, [timed, total, features, capitals, budget]);

  if (loadFailed || !features || !capitals || !target || !targetLngLat) return <GameLoadState onExit={onExit} failed={loadFailed} empty={!!features && !!capitals && !target} />;

  function confirm() {
    if (revealed || answerLockRef.current || finishedRef.current || !pin || !targetLngLat) return;
    answerLockRef.current = true;
    let dist = haversineKm(pin, targetLngLat);
    // Country targets: anywhere inside is a perfect hit, outside counts to the nearest border or
    // coast — a near miss off Chile must not be judged by the country's middle.
    const feat = target.ccn3 ? features?.get(target.ccn3) : undefined;
    if (feat) dist = Math.min(dist, distanceToCountryKm(feat.geometry, pin));
    answeredRef.current += 1;
    setDistKm(dist);
    setRevealed(true);
    const points = Math.round(
      Math.max(0, 1 - dist / MAX_DIST) * BASE_POINTS * DIFFICULTY_MULTIPLIER[difficulty]
    );
    scoreRef.current += points;
    setScore((s) => s + points);
    setEarned(points);
    if (dist <= GOOD_DIST) {
      sound.correct();
      haptic.success();
      if (target.cca3) hitsRef.current.push(target.cca3);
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
    if (finishedRef.current || nextLockRef.current || !revealed) return;
    nextLockRef.current = true;
    if (idx + 1 >= total) {
      doFinish();
      return;
    }
    setIdx(idx + 1);
    answerLockRef.current = false;
    setPin(null);
    setRevealed(false);
    setDistKm(0);
    setEarned(0);
    setResetSignal((s) => s + 1);
  }

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.pin.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 10000} /> : <RoundPill current={idx + 1} total={total} />}
      </GameTopBar>

      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
        <Crosshair className="h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="text-lg font-bold leading-snug">{t("mapclick.prompt", { country: target.label[locale] })}</div>
          <div role="status" className={`min-h-5 text-sm ${revealed ? "font-bold" : "text-muted-foreground"} ${revealed && distKm <= GOOD_DIST ? "text-success" : ""}`}>
            {!revealed ? (pin ? (locale === "de" ? "Zum Verschieben erneut tippen oder bestätigen" : "Tap again to move it, or confirm") : t("pin.tapToPlace"))
              : <>{distKm < 1 ? (locale === "de" ? "Volltreffer!" : "Bullseye!") : t("pin.away", { km: formatNumber(distKm, locale) })}{!practice && earned > 0 && <> · +{formatNumber(earned, locale)}</>}</>}
          </div>
        </div>
        <Button variant="ghost" size="icon" aria-label={t("mapclick.reset")} onClick={() => setResetSignal((s) => s + 1)}>
          <RotateCcw className="h-5 w-5" />
        </Button>
      </div>

      <div className="relative min-h-[260px] flex-1 overflow-hidden bg-sky-50 dark:bg-slate-900/40">
        <PinMap
          onPin={(lng, lat) => setPin([lng, lat])}
          userPin={pin}
          target={revealed ? targetLngLat : null}
          locked={revealed}
          resetSignal={resetSignal}
          fitPoints={revealed && pin ? [pin, targetLngLat] : null}
        />
        <Compass />
      </div>

      <div className="mx-auto w-full max-w-md px-4 py-3">
        {revealed ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Button className="w-full gap-1.5" onClick={next}>
              {idx + 1 >= total ? t("common.continue") : t("common.next")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </motion.div>
        ) : (
          <Button className="w-full" disabled={!pin} onClick={confirm}>
            {t("pin.confirm")}
          </Button>
        )}
      </div>
    </div>
  );
}
