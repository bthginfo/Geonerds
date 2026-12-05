"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Eraser, Loader2, MapPin, Minus, PenLine, RotateCcw, Star, Waypoints, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { useT } from "@/i18n/I18nProvider";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn, formatNumber, haversineKm } from "@/lib/utils";
import { GameLoadState } from "@/games/load-state";
import { CountryMap, type CountryMapHandle, type MapLink, type MapMarker } from "./country-map";
import { CountryPicker } from "./country-picker";
import {
  accuracyOf, cityLngLat, cityName, cityPool, dealRounds, scaleKm, scoreGuess,
  type Accuracy, type City, type CityData, type GuessScore, type LngLat,
} from "./logic";
import { playRegionPoints } from "./projection";
import { loadRegions, regionAt, regionBonus, regionName, regionOfCity, type Region, type RegionSet } from "./regions";
import { DrawPad, type DrawResult } from "./draw-pad";
import { drawFrameKm, drawableCities, loadCityShapes, loadShapeIndex, shapePoints, shapeShare, type CityShape } from "./shapes";

const STORAGE_KEY = "geonerds-city-finder-country";

interface Run {
  cca3: string;
  ccn3: string;
  cities: City[];
  /** Every listed city of the country (the map frame); `cities` may be a subset (Draw the city). */
  allCities: City[];
  rounds: City[];
  scale: number;
  startedAt: number;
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

export function CityFinderGame(handlers: PlayHandlers) {
  const { difficulty, roundCount, practice, onExit, onFinish } = handlers;
  const withRegions = handlers.variant === "regions";
  const drawMode = handlers.variant === "draw";
  const variant = withRegions ? "regions" : drawMode ? "draw" : "classic";
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const [data, setData] = useState<CityData | null>(null);
  const [dataFailed, setDataFailed] = useState(false);
  const [initialCountry, setInitialCountry] = useState<string | null>(null);
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [regionSet, setRegionSet] = useState<{ cca3: string; set: RegionSet } | null>(null);
  const [regionsFailed, setRegionsFailed] = useState(false);
  const [shapeIndex, setShapeIndex] = useState<Record<string, string[]> | null>(null);
  const [shapeIndexFailed, setShapeIndexFailed] = useState(false);
  const [cityShapes, setCityShapes] = useState<{ cca3: string; shapes: Record<string, CityShape> } | null>(null);
  const [shapesFailed, setShapesFailed] = useState(false);
  const [draft, setDraft] = useState<DrawResult | null>(null);
  const [clears, setClears] = useState(0);
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [run, setRun] = useState<Run | null>(null);
  const [phase, setPhase] = useState<"pick" | "play" | "summary">("pick");
  const [index, setIndex] = useState(0);
  const [pin, setPin] = useState<LngLat | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [endedAt, setEndedAt] = useState(0);
  const mapRef = useRef<CountryMapHandle>(null);
  const finishedRef = useRef(false);
  const answeredRef = useRef(-1);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    import("@/data/country-cities.json")
      .then((module) => {
        if (!active) return;
        setInitialCountry(readStoredCountry());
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

  const runCountry = run?.cca3;
  useEffect(() => {
    if (!withRegions || !runCountry) return;
    let active = true;
    loadRegions(runCountry)
      .then((set) => { if (active) setRegionSet({ cca3: runCountry, set }); })
      .catch(() => { if (active) setRegionsFailed(true); });
    return () => { active = false; };
  }, [withRegions, runCountry, mapAttempt]);
  const regions = withRegions && regionSet && regionSet.cca3 === runCountry ? regionSet.set : null;

  useEffect(() => {
    if (!drawMode) return;
    let active = true;
    loadShapeIndex()
      .then((index) => { if (active) setShapeIndex(index); })
      .catch(() => { if (active) setShapeIndexFailed(true); });
    return () => { active = false; };
  }, [drawMode]);
  useEffect(() => {
    if (!drawMode || !runCountry) return;
    let active = true;
    loadCityShapes(runCountry)
      .then((shapes) => { if (active) setCityShapes({ cca3: runCountry, shapes }); })
      .catch(() => { if (active) setShapesFailed(true); });
    return () => { active = false; };
  }, [drawMode, runCountry, mapAttempt]);
  const shapes = drawMode && cityShapes && cityShapes.cca3 === runCountry ? cityShapes.shapes : null;
  const playable = useMemo(
    () => (data ? (drawMode ? (shapeIndex ? drawableCities(data.countries, shapeIndex) : null) : data.countries) : null),
    [data, drawMode, shapeIndex],
  );

  const country = run ? getCountryByCca3(run.cca3) : undefined;
  const countryLabel = country ? countryName(country, locale) : "";
  const framePoints = useMemo(
    () => (run && features ? playRegionPoints(countryGeometry(features, run.ccn3), run.allCities.map(cityLngLat)) : []),
    [run, features],
  );

  const total = run?.rounds.length ?? 0;
  const city = run?.rounds[index];
  const result = results[index];
  /** Draw mode, step 2: the location is scored, the drawing is still open. */
  const drawing = drawMode && Boolean(result) && !result?.shape;
  const revealed = Boolean(result) && !drawing;
  const shape = drawMode && city && shapes ? shapes[city.n] ?? null : null;
  const score = results.reduce((sum, entry) => sum + entry.score.points + entry.bonus + (entry.shape?.points ?? 0), 0);
  const regionHits = results.filter((entry) => entry.cityRegion && entry.pinRegion?.id === entry.cityRegion.id).length;
  const pinRegion = withRegions && pin ? regionAt(pin, regions) : null;
  const done = drawMode ? results.filter((entry) => entry.shape) : results;
  const isCorrect = (entry: RoundResult) => (drawMode ? combinedShare(entry) >= 0.5 : entry.score.correct);
  const correct = done.filter(isCorrect).length;
  let streak = 0;
  let bestStreak = 0;
  for (const entry of done) {
    streak = isCorrect(entry) ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }

  function start(cca3: string) {
    if (!data || !playable) return;
    const cities = playable[cca3];
    const info = getCountryByCca3(cca3);
    if (!cities?.length || !info?.ccn3) return;
    storeCountry(cca3);
    setRun({
      cca3,
      ccn3: String(info.ccn3).padStart(3, "0"),
      cities,
      allCities: data.countries[cca3],
      rounds: dealRounds(cities, difficulty, roundCount, seed, cca3),
      scale: scaleKm(cityPool(cities, difficulty)),
      startedAt: Date.now(),
    });
    answeredRef.current = -1;
    setIndex(0);
    setPin(null);
    setDraft(null);
    setResults([]);
    setPhase("play");
    window.scrollTo({ top: 0 });
  }

  function confirm() {
    if (!run || !city || !pin || result || phase !== "play" || answeredRef.current === index || (withRegions && !regions) || (drawMode && !shape)) return;
    answeredRef.current = index;
    const distance = haversineKm(pin, cityLngLat(city));
    const graded = scoreGuess(distance, run.scale, difficulty, practice);
    const guessRegion = withRegions ? regionAt(pin, regions) : null;
    const trueRegion = withRegions ? regionOfCity(city, regions) : null;
    const bonus = regionBonus(graded.points, Boolean(trueRegion && guessRegion?.id === trueRegion.id));
    const entry: RoundResult = { city, guess: pin, distance, score: graded, accuracy: accuracyOf(graded), pinRegion: guessRegion, cityRegion: trueRegion, bonus };
    setResults((list) => (list.length === index ? [...list, entry] : list));
    if (index + 1 >= total && !drawMode) setEndedAt(Date.now());
    if (graded.correct) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    focusNext();
  }

  /** Draw mode, step 2: score the drawing against the built-up area. */
  function submitDrawing() {
    if (!drawing || !draft || !result || result.shape) return;
    const points = shapePoints(draft.iou, difficulty, practice);
    setResults((list) => list.map((entry, i) => {
      if (i !== index || entry.shape) return entry;
      const next: RoundResult = { ...entry, shape: { iou: draft.iou, points, drawn: draft.drawn } };
      const share = combinedShare(next);
      return { ...next, accuracy: accuracyOf({ share, perfect: share >= 0.9, correct: share >= 0.5 }) };
    }));
    if (index + 1 >= total) setEndedAt(Date.now());
    if (shapeShare(draft.iou) >= 0.5) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    focusNext();
  }

  function focusNext() {
    requestAnimationFrame(() => {
      const button = nextRef.current;
      if (!button) return;
      button.focus({ preventScroll: true });
      const rect = button.getBoundingClientRect();
      if (rect.bottom > window.innerHeight) button.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
    });
  }

  function next() {
    if (!revealed || phase !== "play") return;
    if (index + 1 >= total) {
      sound.finish();
      setPhase("summary");
      window.scrollTo({ top: 0 });
      return;
    }
    setIndex(index + 1);
    setPin(null);
    setDraft(null);
  }

  function finish() {
    if (finishedRef.current || !run) return;
    finishedRef.current = true;
    const rounds = Math.max(1, results.length);
    onFinish({
      score: practice ? 0 : Math.max(0, Math.round(score)),
      correct,
      total: rounds,
      bestStreak,
      durationMs: Math.max(500, Math.round((endedAt || Date.now()) - run.startedAt)),
      countryHits: correct * 2 >= rounds ? [run.cca3] : [],
      mode: `${variant}:${run.cca3}`,
    });
  }

  // Keyboard play: arrows move the pin, +/− zoom, Enter confirms or advances.
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog'], [aria-modal='true']")) return;
      const step = event.shiftKey ? 48 : 12;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (drawing) {
        if (event.key === "Enter" && !event.repeat && !target?.closest("button, a")) { event.preventDefault(); submitDrawing(); }
        return;
      }
      if (arrows[event.key]) {
        if (revealed) return;
        event.preventDefault();
        mapRef.current?.nudge(...arrows[event.key]);
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        mapRef.current?.zoomBy(1.6);
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        mapRef.current?.zoomBy(1 / 1.6);
      } else if (event.key === "Enter" && !event.repeat && !target?.closest("button, a")) {
        event.preventDefault();
        if (revealed) next(); else confirm();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (dataFailed || (drawMode && shapeIndexFailed)) return <GameLoadState onExit={onExit} failed />;
  if (!data || !playable) return <GameLoadState onExit={onExit} />;

  const title = t("games.city-finder.name");

  if (phase === "pick" || !run || !city) {
    return (
      <div className="geo-workbench flex flex-1 flex-col">
        <GameTopBar title={title} onExit={onExit} />
        <CountryPicker countries={playable} difficulty={difficulty} roundCount={roundCount} initial={initialCountry} onPick={start} />
      </div>
    );
  }

  const label = (entry: City) => (entry.a && entry.r ? t("cityfinder.cityInRegion", { city: cityName(entry, locale), region: entry.r }) : cityName(entry, locale));
  const km = (value: number) => (value < 1 ? "<1" : formatNumber(value, locale));
  const flag = country?.cca2.toLowerCase() ?? "";
  const rName = (region: Region | null | undefined) => (region ? regionName(region, locale) : null);

  const mapReady = Boolean(features && (!withRegions || regions) && (!drawMode || shapes));
  const mapArea = (content: React.ReactNode) => mapReady ? content : (
    <div className="flex h-full items-center justify-center p-5 text-center">
      {mapFailed || (withRegions && regionsFailed) || (drawMode && shapesFailed) ? (
        <div role="alert" className="max-w-xs">
          <p className="text-sm leading-relaxed">{t("cityfinder.map.failed")}</p>
          <Button className="mt-3" onClick={() => { setMapFailed(false); setRegionsFailed(false); setShapesFailed(false); setMapAttempt((attempt) => attempt + 1); }}>
            <RotateCcw className="h-4 w-4" aria-hidden />{t("cityfinder.retry")}
          </Button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("cityfinder.map.loading")}</p>
      )}
    </div>
  );

  if (phase === "summary") {
    const markers: MapMarker[] = results.map((entry, i) => ({ key: `t${i}`, kind: "numbered", at: cityLngLat(entry.city), n: i + 1, tone: entry.accuracy }));
    const links: MapLink[] = results.map((entry, i) => ({ key: `l${i}`, from: entry.guess, to: cityLngLat(entry.city), tone: entry.accuracy }));
    const rings = results.map((entry, i) => ({ key: `g${i}`, at: entry.guess }));
    const average = results.reduce((sum, entry) => sum + entry.distance, 0) / Math.max(1, results.length);
    const collected = !practice && correct * 2 >= results.length;
    return (
      <div className="geo-workbench flex flex-1 flex-col">
        <GameTopBar title={title} onExit={onExit}>{!practice && <ScorePill value={score} />}</GameTopBar>
        <section className="relative mx-auto w-full max-w-[760px] flex-1 px-4 pb-8 pt-4" aria-labelledby="city-finder-summary-title">
          <div className="flex items-center gap-3">
            {flag && <FlagImage code={flag} className="h-9 w-auto shrink-0" />}
            <div className="min-w-0">
              <h1 id="city-finder-summary-title" className="text-xl font-bold leading-tight tracking-tight sm:text-2xl">{t("cityfinder.summary.title", { country: countryLabel })}</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("cityfinder.summary.close", { correct, total: results.length })} · {t("cityfinder.summary.average", { km: km(average) })}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-primary tabular-nums">
              {practice ? t("cityfinder.summary.practice") : t("cityfinder.summary.points", { score: formatNumber(score, locale) })}
            </span>
            {drawMode && <span className="rounded-full bg-muted px-3 py-1 text-foreground">{t("cityfinder.draw.average", { percent: Math.round((100 * results.reduce((sum, entry) => sum + (entry.shape?.iou ?? 0), 0)) / Math.max(1, results.length)) })}</span>}
            {withRegions && <span className="rounded-full bg-muted px-3 py-1 text-foreground">{t("cityfinder.summary.regions", { n: regionHits, total: results.length })}</span>}
            {collected && <span className="rounded-full bg-success/10 px-3 py-1 text-success">{t("cityfinder.summary.collection", { country: countryLabel })}</span>}
          </div>
          <div className="relative mt-3 h-[clamp(240px,46svh,520px)] overflow-hidden rounded-2xl border border-border">
            {mapArea(features && (
              <CountryMap features={features} ccn3={run.ccn3} framePoints={framePoints} pin={null} markers={markers} links={links} rings={rings} regions={regions}
                viewKey="summary" label={t("cityfinder.map.label", { country: countryLabel })} />
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("cityfinder.summary.legend")}</p>
          <Button size="lg" className="mt-3 w-full" onClick={finish}>
            {t("cityfinder.summary.continue")}<ArrowRight className="h-4 w-4" aria-hidden />
          </Button>

          <h2 className="mt-6 text-sm font-semibold text-muted-foreground">{t("cityfinder.summary.rounds")}</h2>
          <ol className="mt-2 overflow-hidden rounded-2xl border border-border bg-card">
            {results.map((entry, i) => (
              <li key={i} className="flex items-center gap-3 border-b border-border px-3.5 py-2.5 last:border-b-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[3px] bg-card text-xs font-bold text-foreground" style={{ borderColor: toneColor(entry.accuracy) }} aria-hidden>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <span className="truncate">{label(entry.city)}</span>
                    {entry.city.c && <Star className="h-3.5 w-3.5 shrink-0 fill-current text-muted-foreground" aria-label={t("cityfinder.capital")} />}
                  </span>
                  {withRegions ? (
                    entry.cityRegion && (
                      <span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                        {entry.pinRegion?.id === entry.cityRegion.id && <Check className="h-3 w-3 shrink-0 text-success" aria-label={t("cityfinder.regionMatched")} />}
                        <span className="truncate">{rName(entry.cityRegion)}</span>
                      </span>
                    )
                  ) : entry.city.r && <span className="block truncate text-xs text-muted-foreground">{entry.city.r}</span>}
                </span>
                <span className="shrink-0 text-right">
                  <span className="flex items-center justify-end gap-1 text-sm font-semibold">
                    <AccuracyIcon accuracy={entry.accuracy} />{t(`cityfinder.verdict.${entry.accuracy}`)}
                  </span>
                  <span className="block text-xs tabular-nums text-muted-foreground">
                    {t("cityfinder.off", { km: km(entry.distance) })}{!practice && <> · {t("cityfinder.points", { points: entry.score.points + entry.bonus + (entry.shape?.points ?? 0) })}</>}
                    {entry.shape && <span className="block">{t("cityfinder.draw.overlapShort", { percent: Math.round(entry.shape.iou * 100) })}</span>}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-center text-xs text-muted-foreground">{t(withRegions ? "cityfinder.attributionRegions" : drawMode ? "cityfinder.attributionDraw" : "cityfinder.attribution")}</p>
        </section>
      </div>
    );
  }

  // ---- Playing --------------------------------------------------------------
  const capitalSeen = results.find((entry, i) => i < index && entry.city.c);
  const markers: MapMarker[] = [];
  if (capitalSeen && !(revealed && city.c)) markers.push({ key: "capital", kind: "capital", at: cityLngLat(capitalSeen.city), label: cityName(capitalSeen.city, locale) });
  if (result) markers.push({ key: "truth", kind: "truth", at: cityLngLat(city), label: cityName(city, locale) });
  const links: MapLink[] = result ? [{ key: "line", from: result.guess, to: cityLngLat(city) }] : [];
  const prompt = label(city);
  function regionVerdict(entry: RoundResult): string {
    if (!entry.cityRegion) return "";
    if (entry.pinRegion?.id === entry.cityRegion.id) return t("cityfinder.regionRight", { region: rName(entry.cityRegion)! });
    return t("cityfinder.regionWrong", { city: cityName(entry.city, locale), region: rName(entry.cityRegion)! });
  }
  const [before, after] = t("cityfinder.prompt", { city: "\u0000" }).split("\u0000");
  const announcement = result
    ? t("cityfinder.announce", {
      verdict: t(`cityfinder.verdict.${result.accuracy}`),
      city: cityName(city, locale),
      distance: t("cityfinder.announceDistance", { km: km(result.distance) }),
      points: practice ? "" : t("cityfinder.announcePoints", { points: result.score.points + result.bonus }),
    }).trim() + (withRegions && result.cityRegion ? ` ${regionVerdict(result)}` : "") + (result.shape ? ` ${t("cityfinder.draw.overlap", { percent: Math.round(result.shape.iou * 100) })}.` : drawing ? ` ${t("cityfinder.draw.hint", { city: cityName(city, locale) })}` : "")
    : withRegions && pinRegion ? t("cityfinder.pinRegion", { region: rName(pinRegion)! }) : "";

  return (
    <div className="geo-workbench flex flex-1 flex-col">
      <GameTopBar title={title} onExit={onExit} compactMobileTitle>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        <RoundPill current={index + 1} total={total} />
      </GameTopBar>
      <div className="mx-auto w-full max-w-[760px] px-4 pt-2">
        <ProgressBar value={(index + Number(revealed)) / Math.max(1, total)} />
      </div>
      <section className="relative mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-2.5 px-4 pb-4 pt-2.5" aria-label={title}>
        <div>
          <div className="flex items-start gap-3">
            <h1 className="min-w-0 flex-1 text-xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
              {before}<span className="text-primary">{prompt}</span>{after}
            </h1>
            <span className="mt-0.5 flex max-w-[42%] shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold">
              {flag && <FlagImage code={flag} className="h-3.5 w-auto shrink-0" rounded={false} />}
              <span className="truncate">{countryLabel}</span>
            </span>
          </div>
          <p className="mt-0.5 min-h-5 text-sm text-muted-foreground">
            {drawing
              ? t("cityfinder.draw.hint", { city: cityName(city, locale) })
              : result
              ? t("cityfinder.off", { km: km(result.distance) })
              : withRegions && pin
                ? <span className="inline-flex max-w-full items-center gap-1.5"><Waypoints className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />{pinRegion ? <span className="truncate">{t("cityfinder.pinRegion", { region: rName(pinRegion)! })}</span> : t("cityfinder.pinNoRegion")}</span>
                : pin ? t("cityfinder.hintPlaced") : withRegions ? t("cityfinder.hintRegions") : t("cityfinder.hint")}
          </p>
        </div>

        <div className={cn("relative overflow-hidden rounded-2xl border border-border", withRegions ? "h-[clamp(220px,min(58svh,calc(100svh-23rem)),620px)]" : drawMode ? "h-[clamp(220px,min(56svh,calc(100svh-25rem)),620px)]" : "h-[clamp(220px,min(60svh,calc(100svh-21.5rem)),620px)]")}>
          {mapArea(features && (drawMode && result && shape ? (
            <DrawPad
              key={`${index}:${clears}`}
              features={features}
              ccn3={run.ccn3}
              centre={cityLngLat(city)}
              frameKm={drawFrameKm(shape, cityLngLat(city))}
              shape={shape}
              result={result.shape ? { iou: result.shape.iou, drawn: result.shape.drawn } : null}
              onReady={setDraft}
              label={t("cityfinder.draw.label", { city: cityName(city, locale) })}
            />
          ) : (
            <CountryMap
              ref={mapRef}
              features={features}
              ccn3={run.ccn3}
              framePoints={framePoints}
              pin={result ? result.guess : pin}
              onPin={revealed ? undefined : (at) => { setPin(at); haptic.tap(); }}
              markers={markers}
              links={links}
              focus={result ? [result.guess, cityLngLat(city)] : null}
              regions={regions}
              highlights={withRegions ? [
                ...(result?.cityRegion ? [{ region: result.cityRegion, tone: "truth" as const }] : []),
                ...((result ? result.pinRegion : pinRegion) && (result ? result.pinRegion : pinRegion)!.id !== result?.cityRegion?.id
                  ? [{ region: (result ? result.pinRegion : pinRegion)!, tone: "pin" as const }] : []),
              ] : undefined}
              viewKey={`${run.cca3}:${index}`}
              label={t("cityfinder.map.label", { country: countryLabel })}
            />
          )))}
        </div>

        <p className="sr-only" aria-live="polite">{announcement}</p>

        {result ? (
          <motion.div
            key={index}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="rounded-2xl border border-border bg-card p-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-background" style={{ background: toneColor(result.accuracy) }} aria-hidden>
                <AccuracyIcon accuracy={result.accuracy} large />
              </span>
              <p className="min-w-0 flex-1 font-semibold leading-snug">
                {t(`cityfinder.verdict.${result.accuracy}`)}{" "}
                <span className="whitespace-nowrap font-normal text-muted-foreground">· {t("cityfinder.off", { km: km(result.distance) })}</span>
              </p>
              {!practice && (
                <motion.span
                  initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 18 }}
                  className={cn("shrink-0 rounded-full px-2.5 py-1 text-sm font-bold tabular-nums", result.score.points > 0 ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}
                >
                  {t("cityfinder.points", { points: result.score.points + result.bonus + (result.shape?.points ?? 0) })}
                </motion.span>
              )}
            </div>
            <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
              {city.c && (
                <span className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-px align-[1px] text-[11px] font-semibold text-foreground">
                  <Star className="h-3 w-3 fill-current" aria-hidden />{t("cityfinder.capital")}
                </span>
              )}
              <span className="font-semibold text-foreground">{cityName(city, locale)}</span>
              {withRegions ? result.cityRegion && <> · {rName(result.cityRegion)}</> : city.r && <> · {city.r}</>}
              {city.p > 0 && <> · {t("cityfinder.population", { pop: formatNumber(city.p, locale) })}</>}
            </p>
            {withRegions && result.cityRegion && (
              <p className={cn("mt-1.5 flex items-start gap-1.5 text-xs font-semibold leading-snug", result.pinRegion?.id === result.cityRegion.id ? "text-success" : "text-foreground")}>
                {result.pinRegion?.id === result.cityRegion.id
                  ? <Check className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  : <Waypoints className="mt-px h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                <span>
                  {regionVerdict(result)}
                  {result.bonus > 0 && <> {t("cityfinder.regionBonus", { points: result.bonus })}</>}
                  {result.pinRegion && result.pinRegion.id !== result.cityRegion.id && <span className="font-normal text-muted-foreground"> · {t("cityfinder.yourRegion", { region: rName(result.pinRegion)! })}</span>}
                </span>
              </p>
            )}
            {result.shape && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold leading-snug">
                <PenLine className="mt-px h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                <span>
                  {t("cityfinder.draw.overlap", { percent: Math.round(result.shape.iou * 100) })}
                  {!practice && <span className="font-normal text-muted-foreground"> · {t("cityfinder.draw.split", { location: result.score.points, shape: result.shape.points })}</span>}
                </span>
              </p>
            )}
            {drawing ? (
              <div className="mt-2.5">
                <p className="text-xs leading-snug text-muted-foreground">{t("cityfinder.draw.task")}</p>
                <div className="mt-2 flex gap-2">
                  <Button variant="outline" size="lg" className="flex-1" onClick={() => { setDraft(null); setClears((n) => n + 1); }}>
                    <Eraser className="h-4 w-4" aria-hidden />{t("cityfinder.draw.clear")}
                  </Button>
                  <Button ref={nextRef} size="lg" className="flex-1" disabled={!draft} onClick={submitDrawing}>
                    <Check className="h-4 w-4" aria-hidden />{t("cityfinder.draw.done")}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {result.shape && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{t("cityfinder.draw.legend")}</p>}
                <Button ref={nextRef} size="lg" className="mt-2.5 w-full" onClick={next}>
                  {index + 1 >= total ? t("cityfinder.finish") : t("cityfinder.next")}<ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </>
            )}
          </motion.div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Button size="lg" className="w-full" disabled={!pin || !mapReady} onClick={confirm}>
              <MapPin className="h-4 w-4" aria-hidden />{t("cityfinder.confirm")}
            </Button>
            <p className="hidden text-center text-xs text-muted-foreground sm:block">{t("cityfinder.keys")}</p>
          </div>
        )}
      </section>
    </div>
  );
}

function toneColor(accuracy: Accuracy): string {
  return accuracy === "miss" ? "var(--danger)" : accuracy === "near" ? "var(--warning)" : "var(--success)";
}

function AccuracyIcon({ accuracy, large = false }: { accuracy: Accuracy; large?: boolean }) {
  const size = large ? "h-5 w-5" : "h-3.5 w-3.5";
  if (accuracy === "miss") return <X className={cn(size, !large && "text-danger")} aria-hidden />;
  if (accuracy === "near") return <Minus className={cn(size, !large && "text-warning")} aria-hidden />;
  return <Check className={cn(size, !large && "text-success")} aria-hidden />;
}
