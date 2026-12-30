"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Loader2, RotateCcw } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { ReviewItem } from "@/components/game/review";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { MapDock } from "@/components/map/map-dock";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { useT } from "@/i18n/I18nProvider";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { formatNumber, haversineKm } from "@/lib/utils";
import { GameLoadState } from "@/games/load-state";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { CountryMap, type CountryMapHandle, type MapPlace } from "./country-map";
import { CountryPicker } from "./country-picker";
import { DistanceBoard, DistanceSign, type BoardRow } from "./distance-sign";
import { DrawPad, type DrawResult } from "./draw-pad";
import {
  accuracyOf, cityKey, cityLngLat, cityName, cityPool, countryOfKeys, dealRounds, freshRounds, fullPointsRadiusKm, roundedPeople,
  scaleKm, scoreGuess, zeroPointsRadiusKm, type Accuracy, type City, type CityData, type GuessScore, type LngLat,
} from "./logic";
import { playRegionPoints } from "./projection";
import { clearlyOutside, loadRegions, regionAt, regionBonus, regionName, regionOfCity, type Region, type RegionSet } from "./regions";
import { drawFrameKm, drawableCities, loadCityShapes, loadShapeIndex, shapePoints, shapeShare, type CityShape } from "./shapes";
import type { Size } from "./view";

const STORAGE_KEY = "geonerds-city-finder-country";
const MEASURE_MS = 650;
const FINAL_MS = 1500;

interface Run {
  cca3: string;
  ccn3: string;
  /** Every listed city of the country (the map frame); the rounds may draw from fewer (Draw the city). */
  allCities: City[];
  rounds: City[];
  scale: number;
}

interface RoundResult {
  city: City;
  guess: LngLat;
  distance: number;
  score: GuessScore;
  accuracy: Accuracy;
  /** Regions mode: the pin's region, the city's true region and the bonus earned. */
  pinRegion?: Region | null;
  cityRegion?: Region | null;
  bonus: number;
  /** Draw mode: overlap of the drawing with the built-up area, and its points. */
  shape?: { iou: number; points: number; drawn: LngLat[] };
}

/** Draw mode: location and shape weigh the same for the round's verdict. */
function combinedShare(entry: RoundResult): number {
  return entry.shape ? (entry.score.share + shapeShare(entry.shape.iou)) / 2 : entry.score.share;
}

function readStoredCountry(): string | null {
  try { return window.localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
function storeCountry(cca3: string) {
  try { window.localStorage.setItem(STORAGE_KEY, cca3); } catch { /* private mode */ }
}

function countryGeometry(features: readonly CountryFeature[], ccn3: string): GeoJSON.MultiPolygon {
  const coordinates: GeoJSON.Position[][][] = [];
  for (const feature of features) {
    if (feature.id == null || String(feature.id) !== ccn3) continue;
    const geometry = feature.geometry;
    if (geometry.type === "Polygon") coordinates.push(geometry.coordinates);
    else if (geometry.type === "MultiPolygon") coordinates.push(...geometry.coordinates);
  }
  return { type: "MultiPolygon", coordinates };
}

/** 0 … 1 while something is being measured; every new key starts over. The sign and the line on the map share it. */
function useMeasure(key: string | null, ms: number, still: boolean): number {
  const [state, setState] = useState<{ key: string | null; share: number }>({ key: null, share: 1 });
  useEffect(() => {
    if (!key || still) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / ms));
      setState({ key, share: 1 - (1 - p) ** 2 });
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, ms, still]);
  return !key || still ? 1 : state.key === key ? state.share : 0;
}

export function CityFinderGame({ difficulty, roundCount, practice, challenge, recent, seed: givenSeed, variant: chosen, onExit, onFinish }: PlayHandlers) {
  const withRegions = chosen === "regions";
  const drawMode = chosen === "draw";
  const variant = withRegions ? "regions" : drawMode ? "draw" : "classic";
  const only = useGameInfo()?.only;
  const { t, locale } = useT();
  const still = Boolean(useReducedMotion());

  const [data, setData] = useState<CityData | null>(null);
  const [dataFailed, setDataFailed] = useState(false);
  const [lastCountry, setLastCountry] = useState<string | null>(null);
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [regionSet, setRegionSet] = useState<{ cca3: string; set: RegionSet } | null>(null);
  const [shapeIndex, setShapeIndex] = useState<Record<string, string[]> | null>(null);
  const [cityShapes, setCityShapes] = useState<{ cca3: string; shapes: Record<string, CityShape> } | null>(null);

  const [seed] = useState(() => givenSeed ?? newRunSeed());
  /** Practising mistakes skips the choice: it is about the country just played. */
  const [picked, setPicked] = useState<string | null>(() => countryOfKeys(only));
  const [index, setIndex] = useState(0);
  const [pin, setPin] = useState<LngLat | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);
  /** Draw mode, step 2: the drawing pad is open. */
  const [pad, setPad] = useState(false);
  const [draft, setDraft] = useState<DrawResult | null>(null);
  /** After the last round: the whole map with every pin. */
  const [final, setFinal] = useState(false);
  const [cover, setCover] = useState<Size | null>(null);
  const mapRef = useRef<CountryMapHandle>(null);
  const answeredRef = useRef(-1);
  const startedAt = useRef(0);
  const endedAt = useRef(0);
  const reported = useRef(false);

  useEffect(() => {
    let active = true;
    import("@/data/country-cities.json")
      .then((module) => {
        if (!active) return;
        setLastCountry(readStoredCountry());
        setData(module.default as unknown as CityData);
      })
      .catch(() => { if (active) setDataFailed(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    loadCountries("10m")
      .then((loaded) => { if (active) setFeatures(loaded); })
      .catch(() => { if (active) setMapFailed(true); });
    return () => { active = false; };
  }, [mapAttempt]);

  // With regions the map needs them; the other modes only name the region behind the answer.
  useEffect(() => {
    if (!picked) return;
    let active = true;
    loadRegions(picked)
      .then((set) => { if (active) setRegionSet({ cca3: picked, set }); })
      .catch(() => { if (active && withRegions) setMapFailed(true); });
    return () => { active = false; };
  }, [withRegions, picked, mapAttempt]);
  const allRegions = regionSet?.cca3 === picked ? regionSet?.set ?? null : null;
  const regions = withRegions ? allRegions : null;

  useEffect(() => {
    if (!drawMode) return;
    let active = true;
    loadShapeIndex()
      .then((loaded) => { if (active) setShapeIndex(loaded); })
      .catch(() => { if (active) setDataFailed(true); });
    return () => { active = false; };
  }, [drawMode]);
  useEffect(() => {
    if (!drawMode || !picked) return;
    let active = true;
    loadCityShapes(picked)
      .then((shapes) => { if (active) setCityShapes({ cca3: picked, shapes }); })
      .catch(() => { if (active) setMapFailed(true); });
    return () => { active = false; };
  }, [drawMode, picked, mapAttempt]);
  const shapes = drawMode && cityShapes?.cca3 === picked ? cityShapes?.shapes ?? null : null;

  const playable = useMemo(
    () => (data ? (drawMode ? (shapeIndex ? drawableCities(data.countries, shapeIndex) : null) : data.countries) : null),
    [data, drawMode, shapeIndex],
  );
  const run = useMemo<Run | null>(() => {
    const cities = picked && playable?.[picked], info = picked ? getCountryByCca3(picked) : undefined;
    if (!data || !picked || !cities || !cities.length || !info?.ccn3) return null;
    const rounds = only ? dealRounds(cities, difficulty, 0, seed, picked).filter((city) => only.has(cityKey(picked, city)))
      : challenge ? dealRounds(cities, difficulty, roundCount, seed, picked)
        : freshRounds(cities, difficulty, roundCount, seed, picked, recent);
    return { cca3: picked, ccn3: String(info.ccn3).padStart(3, "0"), allCities: data.countries[picked], rounds, scale: scaleKm(cityPool(cities, difficulty)) };
  }, [data, playable, picked, only, challenge, recent, difficulty, roundCount, seed]);
  useEffect(() => { if (run) startedAt.current = Date.now(); }, [run]);

  const country = run ? getCountryByCca3(run.cca3) : undefined;
  const countryLabel = country ? countryName(country, locale) : "";
  const geometry = useMemo(() => (run && features ? countryGeometry(features, run.ccn3) : null), [run, features]);
  const framePoints = useMemo(() => (run && geometry ? playRegionPoints(geometry, run.allCities.map(cityLngLat)) : []), [run, geometry]);

  const total = run?.rounds.length ?? 0;
  const city = run?.rounds[index];
  const result = results[index];
  const shape = drawMode && city && shapes ? shapes[city.n] ?? null : null;
  /** The location is on the table; in draw mode the drawing may still be open. */
  const located = Boolean(result) && !pad;
  const drawing = pad && !result?.shape;
  const complete = total > 0 && results.length >= total && (!drawMode || Boolean(results[total - 1]?.shape));
  const pinRegion = withRegions && pin ? regionAt(pin, regions) : null;
  const outside = useMemo(
    () => Boolean(pin && !result && geometry && run && clearlyOutside(pin, geometry.coordinates, Math.max(8, fullPointsRadiusKm(run.scale)))),
    [pin, result, geometry, run],
  );
  const score = results.reduce((sum, entry) => sum + entry.score.points + entry.bonus + (entry.shape?.points ?? 0), 0);
  const isCorrect = (entry: RoundResult) => (drawMode ? Boolean(entry.shape) && combinedShare(entry) >= 0.5 : entry.score.correct);
  const done = drawMode ? results.filter((entry) => entry.shape) : results;
  const correct = done.filter(isCorrect).length;
  let streak = 0;
  let bestStreak = 0;
  for (const entry of done) {
    streak = isCorrect(entry) ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }

  const measured = useMeasure(final ? "final" : result ? `${index}` : null, final ? FINAL_MS : MEASURE_MS, still);
  const km = (value: number) => (value < 1 ? "<1" : formatNumber(value, locale));
  const regionFor = (entry: City) => { const region = regionOfCity(entry, allRegions); return region ? regionName(region, locale) : entry.a ? entry.r : null; };
  const label = (entry: City) => { const region = entry.a && regionFor(entry); return region ? t("cityfinder.cityInRegion", { city: cityName(entry, locale), region }) : cityName(entry, locale); };
  const averageKm = km(results.reduce((sum, entry) => sum + entry.distance, 0) / Math.max(1, results.length));
  const averageOverlap = Math.round((100 * done.reduce((sum, entry) => sum + (entry.shape?.iou ?? 0), 0)) / Math.max(1, done.length));
  const regionHits = results.filter((entry) => entry.cityRegion && entry.pinRegion?.id === entry.cityRegion.id).length;
  const summary = drawMode ? t("cityfinder.summary.draw", { correct, total: results.length, km: averageKm, percent: averageOverlap })
    : [
      t("cityfinder.summary.close", { correct, total: results.length, km: averageKm }),
      withRegions && t("cityfinder.summary.regions", { n: regionHits, total: results.length }),
    ].filter(Boolean).join(" ");

  /** The answer bar lies over the map, which has to keep pin and city clear of it. */
  const dockRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const measure = () => {
      const wide = window.innerWidth >= 640;
      const next = { w: wide ? node.offsetWidth + 16 : window.innerWidth, h: node.offsetHeight + (wide ? 16 : 0) };
      setCover((old) => (old && old.w === next.w && old.h === next.h ? old : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => { observer.disconnect(); setCover(null); };
  }, []);

  function start(cca3: string) {
    storeCountry(cca3);
    setLastCountry(cca3);
    answeredRef.current = -1;
    setIndex(0);
    setPin(null);
    setDraft(null);
    setPad(false);
    setResults([]);
    setPicked(cca3);
  }

  function confirm() {
    if (!run || !city || !pin || result || final || answeredRef.current === index || (withRegions && !regions) || (drawMode && !shape)) return;
    answeredRef.current = index;
    const distance = haversineKm(pin, cityLngLat(city));
    const graded = scoreGuess(distance, run.scale, difficulty, practice);
    const cityRegion = withRegions ? regionOfCity(city, regions) : null;
    const bonus = regionBonus(graded.points, Boolean(cityRegion && pinRegion?.id === cityRegion.id));
    const entry: RoundResult = { city, guess: pin, distance, score: graded, accuracy: accuracyOf(graded), pinRegion, cityRegion, bonus };
    setResults((list) => (list.length === index ? [...list, entry] : list));
    if (index + 1 >= total) endedAt.current = Date.now();
    if (graded.correct) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
  }

  /** Draw mode, step 2: score the drawing against the built-up area. */
  function submitDrawing() {
    if (!drawing || !draft || !result || result.shape) return;
    const points = shapePoints(draft.iou, difficulty, practice);
    setResults((list) => list.map((entry, i) => {
      if (i !== index || entry.shape) return entry;
      const next: RoundResult = { ...entry, shape: { iou: draft.iou, points, drawn: draft.drawn } };
      const mean = combinedShare(next), share = mean < 0.1 ? 0 : mean;
      return { ...next, accuracy: accuracyOf({ share, perfect: share >= 0.9, correct: share >= 0.5 }) };
    }));
    if (index + 1 >= total) endedAt.current = Date.now();
    if (shapeShare(draft.iou) >= 0.5) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
  }

  function next() {
    if (!result || final || drawing) return;
    if (drawMode && !pad) { setPad(true); return; }
    setPad(false);
    setDraft(null);
    if (index + 1 >= total) { setFinal(true); return; }
    setIndex(index + 1);
    setPin(null);
  }

  function handOver() {
    if (reported.current || !run || !results.length) return;
    reported.current = true;
    const latLng = ([lng, lat]: LngLat): [number, number] => [lat, lng];
    const review: ReviewItem[] = results.map((entry) => ({
      key: cityKey(run.cca3, entry.city),
      good: isCorrect(entry),
      answer: label(entry.city),
      subject: [t("cityfinder.off", { km: km(entry.distance) }), entry.shape && t("cityfinder.draw.overlap", { percent: Math.round(entry.shape.iou * 100) })].filter(Boolean).join(", "),
      at: latLng(cityLngLat(entry.city)),
      from: latLng(entry.guess),
    }));
    onFinish({
      score: practice ? 0 : Math.max(0, Math.round(score)),
      correct,
      total: results.length,
      bestStreak,
      durationMs: Math.max(500, Math.round((endedAt.current || Date.now()) - startedAt.current)),
      countryHits: correct * 2 >= results.length ? [run.cca3] : [],
      mode: `${variant}:${run.cca3}`,
      marks: review.map((item) => item.good),
      review,
      wrap: { title: t("cityfinder.summary.title", { country: countryLabel }), detail: summary },
    });
  }
  useCommitOnLeave(handOver, { active: complete, hiddenMs: 20_000 });

  // Keyboard play: arrows move the pin, +/− zoom, Enter confirms or goes on.
  useEffect(() => {
    if (!run) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog'], [aria-modal='true']")) return;
      const step = event.shiftKey ? 48 : 12;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (event.key === "Enter") {
        if (event.repeat || target?.closest("button, a")) return;
        event.preventDefault();
        if (final) handOver(); else if (drawing) submitDrawing(); else if (result) next(); else confirm();
      } else if (pad) {
        return;
      } else if (arrows[event.key]) {
        event.preventDefault();
        mapRef.current?.nudge(...arrows[event.key]);
      } else if ("+=".includes(event.key)) {
        event.preventDefault();
        mapRef.current?.zoomBy(1.6);
      } else if ("-_".includes(event.key)) {
        event.preventDefault();
        mapRef.current?.zoomBy(1 / 1.6);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const places = useMemo<MapPlace[]>(() => {
    const known = final ? results : results.slice(0, index);
    return known.map((entry) => ({
      key: entry.city.n,
      at: cityLngLat(entry.city),
      name: cityName(entry.city, locale),
      capital: Boolean(entry.city.c),
      ...(final ? { tone: entry.accuracy, guess: entry.guess } : {}),
    }));
  }, [results, index, final, locale]);
  const target = useMemo(() => (result && !final ? { at: cityLngLat(result.city), name: cityName(result.city, locale) } : null), [result, final, locale]);
  /** Names for the drawing sheet, without those that are still to be asked. */
  const towns = useMemo(() => {
    const open = new Set(run?.rounds.slice(index).map((entry) => entry.n));
    return (run?.allCities ?? []).filter((entry) => !open.has(entry.n)).map((entry) => ({ name: cityName(entry, locale), at: cityLngLat(entry) }));
  }, [run, index, locale]);
  const onPin = useCallback((at: LngLat) => { setPin(at); haptic.tap(); }, []);
  const focusOnce = useCallback((node: HTMLButtonElement | null) => { node?.focus({ preventScroll: true }); }, []);

  const title = t("games.city-finder.name");
  if (dataFailed) return <GameLoadState onExit={onExit} failed />;
  if (!data || !playable) return <GameLoadState onExit={onExit} />;
  if (!run || !city) {
    return (
      <div className="flex flex-1 flex-col">
        <GameTopBar title={title} onExit={onExit} />
        <CountryPicker countries={playable} difficulty={difficulty} roundCount={roundCount} initial={lastCountry} onPick={start}
          attribution={t(withRegions ? "cityfinder.attributionRegions" : drawMode ? "cityfinder.attributionDraw" : "cityfinder.attribution")} />
      </div>
    );
  }

  const flag = country?.cca2.toLowerCase() ?? "";
  const finalTitle = t("cityfinder.summary.title", { country: countryLabel });
  const mapReady = Boolean(features && (!withRegions || regions) && (!drawMode || shapes));
  const name = cityName(city, locale);
  const trueRegion = regionFor(city);
  const pinNote = outside ? t("cityfinder.pinOutside") : withRegions && pinRegion ? t("cityfinder.pinRegion", { region: regionName(pinRegion, locale) }) : null;
  const percent = result?.shape ? Math.round(result.shape.iou * 100) : null;
  const signValue = pad ? (percent === null ? "?" : `${percent}`) : !result ? "?" : measured < 1 ? formatNumber(result.distance * measured, locale) : km(result.distance);
  const hint = pad ? t(draft ? "cityfinder.draw.again" : "cityfinder.draw.hint") : t(pin ? "cityfinder.hintPlaced" : "cityfinder.hint");
  const announcement = final ? `${finalTitle}. ${summary}`
    : drawing ? t("cityfinder.draw.hint")
      : result ? "" : pinNote ?? t("cityfinder.announceRound", { n: index + 1, total, city: label(city) });

  const boardRows: BoardRow[] = (final ? [...results].sort((a, b) => a.distance - b.distance) : results.slice(0, index).reverse())
    .map((entry) => ({ key: entry.city.n, name: label(entry.city), value: [`${km(entry.distance)}\u00a0km`, entry.shape && t("cityfinder.percent", { percent: Math.round(entry.shape.iou * 100) })].filter(Boolean).join(", "), good: isCorrect(entry) }));

  const facts = result && (
    <>
      {withRegions && result.cityRegion && (
        <p>{result.pinRegion?.id !== result.cityRegion.id ? result.pinRegion && t("cityfinder.yourRegion", { region: regionName(result.pinRegion, locale) })
          : result.bonus > 0 ? t("cityfinder.regionBonus", { points: result.bonus }) : t("cityfinder.regionRight")}</p>
      )}
      {city.p > 0 && <p>{t(city.c ? "cityfinder.populationCapital" : "cityfinder.population", { pop: roundedPeople(city.p, locale) })}</p>}
    </>
  );

  const pill = "dock-in geo-glass flex min-h-13 items-center justify-center rounded-2xl px-4 py-1.5 text-center text-sm font-semibold leading-tight shadow-lg ring-1 ring-border/60";
  const action = final ? (
    <Button ref={focusOnce} size="lg" className="w-full rounded-2xl shadow-xl" onClick={handOver}>{t("cityfinder.summary.continue")}<ArrowRight className="h-5 w-5" aria-hidden /></Button>
  ) : result ? null : pin ? (
    <Button size="lg" className="dock-in w-full rounded-2xl py-1.5 shadow-xl" onClick={confirm}>
      <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />
      <span className="min-w-0 leading-tight">{t("cityfinder.confirm")}{pinNote && <span className="block text-xs font-semibold leading-tight opacity-90">{pinNote}</span>}</span>
    </Button>
  ) : <p className={`${pill} lg:hidden`}>{hint}</p>;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={title}
        onExit={() => { if (complete) handOver(); else if (!results.length && !only) setPicked(null); else onExit(); }}
        leave={complete ? undefined : { done: results.length, total, practice, challenge, onFinish: handOver }}>
        {!final && <RoundPill current={index + 1} total={total} />}
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={done.length / Math.max(1, total)} />
      <p className="sr-only" aria-live="polite">{announcement}</p>

      <div className="map-stage flex-none! max-lg:h-[calc(100dvh-3.6rem)]! max-lg:min-h-0! max-lg:[grid-template-rows:auto_minmax(0,1fr)_auto]!">
        <div className="area-head">
          {final ? (
            <div className="flex h-[62px] items-center gap-3 lg:h-auto lg:flex-col lg:items-start lg:gap-4">
              <FlagImage code={flag} className="h-9 w-auto max-w-14 shrink-0 rounded-md lg:h-16 lg:max-w-28" />
              <div className="@container min-w-0 flex-1 lg:w-full">
                <h2 className="whitespace-nowrap font-display font-bold leading-none lg:whitespace-normal lg:text-4xl!" style={{ fontSize: `min(1.5rem, ${(100 / (finalTitle.length * 0.5)).toFixed(2)}cqw)` }}>{finalTitle}</h2>
                <p className="mt-1 text-[13px] leading-[1.3] text-muted-foreground lg:mt-2.5 lg:text-base">{summary}</p>
              </div>
            </div>
          ) : (
            <>
              <h2 className="sr-only">{pad ? t("cityfinder.draw.label", { city: name }) : t("cityfinder.prompt", { city: label(city) })}</h2>
              <div key={index} className="prompt-in"><DistanceSign name={name} place={city.a && trueRegion ? `${trueRegion}, ${countryLabel}` : countryLabel} flag={flag} value={signValue} unit={pad ? "%" : "km"} /></div>
              {(!result || drawing) && (
                <div className="mt-5 hidden space-y-2 text-[15px] leading-relaxed lg:block">
                  <p className="text-lg font-semibold leading-snug">{hint}</p>
                  {!pad && <p className="text-muted-foreground">{t("cityfinder.rule", { full: formatNumber(fullPointsRadiusKm(run.scale), locale), zero: formatNumber(zeroPointsRadiusKm(run.scale), locale) })}</p>}
                  <p className="text-muted-foreground">{t(pad ? "cityfinder.draw.keys" : "cityfinder.keys")}</p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="area-map map-sea">
          {!mapReady || !features ? (
            <div className="grid h-full place-items-center p-5 text-center">
              {mapFailed ? (
                <div role="alert" className="max-w-xs rounded-2xl bg-card p-5 shadow-lg">
                  <p className="text-sm leading-relaxed">{t("cityfinder.map.failed")}</p>
                  <Button className="mt-3" onClick={() => { setMapFailed(false); setMapAttempt((attempt) => attempt + 1); }}><RotateCcw className="h-4 w-4" aria-hidden />{t("cityfinder.retry")}</Button>
                </div>
              ) : (
                <p role="status" className="flex items-center gap-2 text-sm font-semibold"><Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />{t("cityfinder.map.loading")}</p>
              )}
            </div>
          ) : pad && result && shape ? (
            <DrawPad key={index} features={features} ccn3={run.ccn3} centre={cityLngLat(city)} frameKm={drawFrameKm(shape, cityLngLat(city))} shape={shape} towns={towns}
              result={result.shape ? { iou: result.shape.iou, drawn: result.shape.drawn } : null} onReady={setDraft} cover={cover}
              label={t("cityfinder.draw.label", { city: name })}
              action={!drawing ? null : draft
                ? <Button size="lg" className="dock-in pointer-events-auto w-full rounded-2xl shadow-xl" onClick={submitDrawing}><Check className="h-5 w-5" strokeWidth={3} aria-hidden />{t("cityfinder.draw.done")}</Button>
                : <p className={`${pill} lg:hidden`}>{hint}</p>} />
          ) : (
            <CountryMap
              ref={mapRef}
              features={features}
              ccn3={run.ccn3}
              framePoints={framePoints}
              pin={final ? null : result ? result.guess : pin}
              onPin={result || final ? undefined : onPin}
              places={places}
              target={target}
              measured={measured}
              regions={regions}
              highlights={withRegions && !final ? [
                ...(result?.cityRegion && measured >= 1 ? [{ region: result.cityRegion, tone: "truth" as const }] : []),
                ...(pinRegion && !(measured >= 1 && pinRegion.id === result?.cityRegion?.id) ? [{ region: pinRegion, tone: "pin" as const }] : []),
              ] : undefined}
              viewKey={final ? "final" : `${index}`}
              label={t("cityfinder.map.label", { country: countryLabel })}
              cover={cover}
              action={action}
            />
          )}

          {located && result && !final && (
            <MapDock>
              <div ref={dockRef}>
                <AnswerDock key={index} good={result.score.correct} title={t(`cityfinder.verdict.${accuracyOf(result.score)}`, { km: km(result.distance) })}
                  answer={trueRegion && trueRegion !== name ? `${name}, ${trueRegion}` : name}
                  points={result.score.points + result.bonus} streak={drawMode ? 0 : streak} onNext={next}
                  nextLabel={drawMode ? t("cityfinder.draw.start") : index + 1 >= total ? t("cityfinder.finish") : undefined}>{facts}</AnswerDock>
              </div>
            </MapDock>
          )}
          {pad && result?.shape && (
            <MapDock>
              <div ref={dockRef}>
                <AnswerDock key={index} good={isCorrect(result)} title={t("cityfinder.draw.overlap", { percent: percent ?? 0 })} points={result.shape.points} streak={streak} onNext={next}
                  nextLabel={index + 1 >= total ? t("cityfinder.finish") : undefined}>
                  <p>{t("cityfinder.draw.legend")}{!practice && ` ${t("cityfinder.draw.split", { location: result.score.points, shape: result.shape.points })}`}</p>
                </AnswerDock>
              </div>
            </MapDock>
          )}
        </div>

        <div className="area-panel hidden lg:block">
          {boardRows.length > 0 && <DistanceBoard rows={boardRows} label={t("cityfinder.board")} good={t("cityfinder.boardGood")} bad={t("cityfinder.boardBad")} />}
        </div>
      </div>
    </div>
  );
}
