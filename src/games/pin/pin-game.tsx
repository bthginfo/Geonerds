"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Check, Flag, Landmark } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { ReviewItem } from "@/components/game/review";
import { usePracticeRounds } from "@/components/game/game-help";
import { AnswerDock } from "@/components/game/answer-dock";
import { FlagImage } from "@/components/flag-image";
import { PinMap } from "@/components/map/pin-map";
import { MapDock, MAP_DOCK_PX } from "@/components/map/map-dock";
import { distanceToCountryKm, featuresByCcn3, type CountryFeature } from "@/lib/geo";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Compass } from "@/components/map/compass";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3, poolForDifficulty } from "@/data/countries";
import { placesForDifficulty } from "./places";
import { BASE_POINTS, DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { capitalLabel } from "@/games/aliases";
import { pickFresh } from "@/games/recent";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import { cn, haversineKm, formatNumber, shuffle } from "@/lib/utils";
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

type TargetKind = "country" | "capital" | "place";

interface PinTarget {
  key: string;
  kind: TargetKind;
  /** Both languages: switching mid-run must not deal new targets. */
  label: { en: string; de: string };
  lng: number;
  lat: number;
  /** For country targets — clicking anywhere inside this country counts as 0 km. */
  ccn3?: string | null;
  /** Country this target belongs to (country & capital targets) — feeds the collection. */
  cca3?: string;
}

const KIND_ICON = { country: Flag, capital: Building2, place: Landmark } as const;
const KIND_LABEL: Record<TargetKind, { en: string; de: string }> = {
  country: { en: "Country", de: "Land" },
  capital: { en: "Capital city", de: "Hauptstadt" },
  place: { en: "Place", de: "Ort" },
};

/** German capital name where one exists; the map data only carries English names. */
function capitalName(capital: Capital): string {
  const country = getCountryByCca3(capital.code);
  const german = country && capitalLabel(country, "de");
  return german && german !== country.capital ? german : capital.en;
}

export function PinGame({ difficulty, roundCount, timed, recent, practice, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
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

  const all = useMemo<PinTarget[]>(() => {
    if (!features || !capitals) return [];
    const pool = poolForDifficulty(difficulty);
    const poolCca3 = new Set(pool.map((c) => c.cca3));

    const countryPool: PinTarget[] = pool
      .filter((c): c is Country & { latlng: [number, number] } => !!c.latlng && !!c.ccn3 && features.has(String(c.ccn3)))
      .map((c) => ({ key: `country:${c.cca3}`, kind: "country", label: c.name, lng: c.latlng[1], lat: c.latlng[0], ccn3: String(c.ccn3), cca3: c.cca3 }));
    const capitalPool: PinTarget[] = capitals
      .filter((cap) => poolCca3.has(cap.code))
      .map((cap) => ({ key: `capital:${cap.code}`, kind: "capital", label: { en: cap.en, de: capitalName(cap) }, lng: cap.lng, lat: cap.lat, cca3: cap.code }));
    const placePool: PinTarget[] = placesForDifficulty(difficulty).map((p) => ({ key: `place:${p.en}`, kind: "place", label: { en: p.en, de: p.de }, lng: p.lng, lat: p.lat }));

    if (roundCount === 0) return shuffle([...countryPool, ...capitalPool, ...placePool]);
    const take = (list: PinTarget[], count: number) => pickFresh(list, (target) => target.key, count, Math.random, recent);
    // Blend ~40% countries, ~30% capitals, ~30% cities/landmarks.
    const caps = take(capitalPool, Math.min(capitalPool.length, Math.round(roundCount * 0.3)));
    const places = take(placePool, Math.min(placePool.length, Math.round(roundCount * 0.3)));
    const countries = take(countryPool, Math.max(0, roundCount - caps.length - places.length));
    return shuffle([...countries, ...caps, ...places]);
  }, [difficulty, roundCount, features, capitals, recent]);
  const targets = usePracticeRounds(all, (target) => target.key);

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
  const [results, setResults] = useState<{ target: PinTarget; km: number }[]>([]);

  const startRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const answeredRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const hitsRef = useRef<string[]>([]);
  const reviewRef = useRef<ReviewItem[]>([]);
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
      marks: reviewRef.current.map((item) => item.good),
      review: reviewRef.current,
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

  const country = target.cca3 ? getCountryByCca3(target.cca3) : undefined;
  const bullseye = distKm < 1;
  const away = bullseye ? (de ? "Volltreffer!" : "Bullseye!") : t("pin.away", { km: formatNumber(distKm, locale) });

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
    setResults((list) => [...list, { target, km: dist }]);
    const good = dist <= GOOD_DIST;
    reviewRef.current.push({
      key: target.key, good, answer: target.label[locale], flag: country?.flag,
      subject: dist < 1 ? (de ? "Volltreffer" : "bullseye") : `${formatNumber(dist, locale)} km`,
      // Whole countries are coloured on the map of the run, places get a dot and a line from the pin.
      ...(target.ccn3 ? {} : { at: [target.lat, target.lng], from: [pin[1], pin[0]] }),
    });
    if (good) {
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

  const Icon = KIND_ICON[target.kind];
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.pin.name")} onExit={onExit} leave={{ done: results.length, total, practice, challenge, onFinish: doFinish }}>
        <RoundPill current={idx + 1} total={total} />
        {!practice && <StreakPill value={streak} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 10000} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={results.length / total} />

      <div className="map-stage">
        <div className="area-head">
          <div key={target.key} className="prompt-in mx-auto flex max-w-3xl items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground lg:h-16 lg:w-16"><Icon className="h-6 w-6 lg:h-8 lg:w-8" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-balance font-display text-[26px] font-bold leading-none lg:text-4xl">{target.label[locale]}</h2>
              <p className="mt-1 text-sm leading-tight text-muted-foreground">{KIND_LABEL[target.kind][locale]}. {!pin ? t("pin.tapToPlace") : de ? "Tippe erneut, um ihn zu versetzen." : "Tap again to move it."}</p>
            </div>
          </div>
        </div>

        <div className="area-map map-sea">
          <PinMap
            onPin={(lng, lat) => setPin([lng, lat])}
            userPin={pin}
            target={revealed ? targetLngLat : null}
            targetLabel={target.label[locale]}
            lineLabel={bullseye ? undefined : `${formatNumber(distKm, locale)} km`}
            locked={revealed}
            resetSignal={resetSignal}
            fitPoints={revealed && pin ? [pin, targetLngLat] : null}
            bottomInset={revealed ? MAP_DOCK_PX : pin ? 72 : 0}
          />
          <Compass />
          {pin && !revealed && (
            <div className="dock-in absolute inset-x-4 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 mx-auto max-w-sm">
              <Button size="lg" className="w-full rounded-2xl shadow-xl" onClick={confirm}><Check className="h-5 w-5" strokeWidth={3} aria-hidden />{de ? "Hier ist es" : "It is here"}</Button>
            </div>
          )}
          {revealed && (
            <MapDock>
              <AnswerDock
                key={target.key} good={distKm <= GOOD_DIST} title={away} answer={target.label[locale]} flag={country?.flag}
                points={practice ? 0 : earned} streak={streak} last={idx + 1 >= total} onNext={next}
              >
                {country && target.kind === "capital" && <p>{de ? `Hauptstadt von ${countryName(country, locale)}` : `Capital of ${countryName(country, locale)}`}</p>}
              </AnswerDock>
            </MapDock>
          )}
        </div>

        <div className="area-panel hidden lg:block">
          {results.length > 0 && (
            <ol className="space-y-1.5">
              {results.map((result) => (
                <li key={result.target.key} className="flex items-center gap-3 rounded-xl bg-card px-3 py-2 text-sm shadow-sm ring-1 ring-inset ring-border/60">
                  {result.target.cca3 && <FlagImage code={getCountryByCca3(result.target.cca3)!.flag} alt="" className="w-7 shrink-0 rounded-[3px]" />}
                  <span className="min-w-0 flex-1 font-semibold leading-tight">{result.target.label[locale]}</span>
                  <span className={cn("shrink-0 font-display text-base font-bold tabular-nums", result.km <= GOOD_DIST ? "text-success" : "text-danger")}>{result.km < 1 ? (de ? "Volltreffer" : "Bullseye") : `${formatNumber(result.km, locale)} km`}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
