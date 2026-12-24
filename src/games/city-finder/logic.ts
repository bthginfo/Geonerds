import type { Difficulty, Locale } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { createSeededRandom } from "@/lib/random";
import { haversineKm } from "@/lib/utils";
import { pickFresh, type Recent } from "@/games/recent";

/** One place from src/data/country-cities.json (see scripts/build-country-cities.mjs). */
export interface City {
  /** English name. */
  n: string;
  /** German name, only when it differs. */
  d?: string;
  la: number;
  lo: number;
  /** Population estimate (Natural Earth POP_MAX, usually the metro area). */
  p: number;
  /** 1 for the national capital. */
  c?: 1;
  /** Admin-1 region (state/province), local spelling. */
  r?: string;
  /** 1 when another place in the country shares the name: the prompt then names the region. */
  a?: 1;
}

export interface CityData {
  source: string;
  sourceSha256: string;
  countries: Record<string, City[]>;
}

export type LngLat = [number, number];

/** Easy plays a country's 10 best-known places, Medium 20, Hard all (≤ 40). */
export const POOL_SIZE: Record<Difficulty, number> = { easy: 10, medium: 20, hard: 40 };
/** A country is offered at a difficulty only with at least this many places. */
export const MIN_CITIES: Record<Difficulty, number> = { easy: 5, medium: 8, hard: 10 };
export const MAX_ROUND_POINTS = 100;
/** Distances are judged against the size of the country's play area. */
export const MIN_SCALE_KM = 60;
export const ZERO_AT_SCALE = 0.4;
export const FULL_AT_SCALE = 0.02;
export const MIN_FULL_KM = 5;

export function cityPool(cities: readonly City[], difficulty: Difficulty): City[] {
  return cities.slice(0, POOL_SIZE[difficulty]);
}

export function playableCountryCodes(countries: Record<string, readonly City[]>, difficulty: Difficulty): string[] {
  return Object.keys(countries).filter((code) => countries[code].length >= MIN_CITIES[difficulty]);
}

/** 0 means the whole pool; anything larger than the pool is capped. */
export function roundsFor(poolSize: number, roundCount: number): number {
  return roundCount > 0 ? Math.min(roundCount, poolSize) : poolSize;
}

/** Deterministic per seed and country: the same seed always deals the same cities in the same order. */
export function dealRounds(cities: readonly City[], difficulty: Difficulty, roundCount: number, seed: string, cca3: string): City[] {
  const pool = cityPool(cities, difficulty);
  const random = createSeededRandom(`city-finder:${seed}:${cca3}`);
  const deck = [...pool];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, roundsFor(pool.length, roundCount));
}

/** Names a city in the review list and in the history of asked questions. */
export function cityKey(cca3: string, city: Pick<City, "n">): string {
  return `${cca3.toLowerCase()}:${city.n}`;
}

/** The country whose cities are practised again, from the keys of the missed ones. */
export function countryOfKeys(keys: ReadonlySet<string> | undefined): string | null {
  const [first] = keys ?? [];
  return first ? first.split(":")[0].toUpperCase() : null;
}

/** Rounds of a free run: cities that did not come up lately first. Without a history the seed alone decides. */
export function freshRounds(cities: readonly City[], difficulty: Difficulty, roundCount: number, seed: string, cca3: string, recent?: Recent): City[] {
  const pool = cityPool(cities, difficulty);
  const wanted = roundsFor(pool.length, roundCount);
  const known = recent && [...recent.seen, ...recent.missed].some((key) => pool.some((city) => cityKey(cca3, city) === key));
  if (!known || wanted >= pool.length) return dealRounds(cities, difficulty, roundCount, seed, cca3);
  return pickFresh(pool, (city) => cityKey(cca3, city), wanted, createSeededRandom(`city-finder:${seed}:${cca3}:fresh`), recent);
}

export function cityName(city: City, locale: Locale): string {
  return locale === "de" ? city.d ?? city.n : city.n;
}

export function cityLngLat(city: City): LngLat {
  return [city.lo, city.la];
}

/** Longitudes unwrapped around their circular mean, so a pool across ±180° stays contiguous. */
export function unwrapLongitudes(lngs: readonly number[]): number[] {
  if (!lngs.length) return [];
  const toRad = Math.PI / 180;
  const x = lngs.reduce((sum, lng) => sum + Math.cos(lng * toRad), 0);
  const y = lngs.reduce((sum, lng) => sum + Math.sin(lng * toRad), 0);
  const center = Math.atan2(y, x) / toRad;
  return lngs.map((lng) => {
    let value = lng;
    while (value - center > 180) value -= 360;
    while (value - center < -180) value += 360;
    return value;
  });
}

/** Country scale s: the great-circle diagonal of the pool's bounding box, at least 60 km. */
export function scaleKm(cities: readonly City[]): number {
  if (cities.length < 2) return MIN_SCALE_KM;
  const lngs = unwrapLongitudes(cities.map((city) => city.lo));
  const lats = cities.map((city) => city.la);
  const diagonal = haversineKm([Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]);
  return Math.max(MIN_SCALE_KM, diagonal);
}

export interface GuessScore {
  /** Points earned (0 in practice). */
  points: number;
  /** Points this round could have earned in ranked play. */
  max: number;
  /** 0…1 accuracy share, independent of practice. */
  share: number;
  /** At least half of the round's maximum. */
  correct: boolean;
  /** Inside the full-points radius. */
  perfect: boolean;
}

export function fullPointsRadiusKm(scale: number): number {
  return Math.max(MIN_FULL_KM, FULL_AT_SCALE * scale);
}

export function zeroPointsRadiusKm(scale: number): number {
  return ZERO_AT_SCALE * scale;
}

export function scoreGuess(distanceKm: number, scale: number, difficulty: Difficulty, practice = false): GuessScore {
  const max = Math.round(MAX_ROUND_POINTS * DIFFICULTY_MULTIPLIER[difficulty]);
  const distance = Number.isFinite(distanceKm) ? Math.max(0, distanceKm) : Infinity;
  const perfect = distance <= fullPointsRadiusKm(scale);
  const share = perfect ? 1 : Math.max(0, 1 - distance / zeroPointsRadiusKm(scale));
  const ranked = perfect ? max : Math.round(MAX_ROUND_POINTS * share * DIFFICULTY_MULTIPLIER[difficulty]);
  return { points: practice ? 0 : ranked, max, share, correct: share >= 0.5, perfect };
}

export type Accuracy = "perfect" | "good" | "near" | "miss";

/** Text-labelled accuracy bands for feedback and the summary map. */
export function accuracyOf(score: Pick<GuessScore, "share" | "perfect" | "correct">): Accuracy {
  if (score.perfect || score.share >= 0.9) return "perfect";
  if (score.correct) return "good";
  if (score.share >= 0.25) return "near";
  return "miss";
}

/** Population estimates, rounded to what they are worth: "3,4 Millionen", "167.000". */
export function roundedPeople(people: number, locale: Locale): string {
  const format = (value: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
  if (people >= 950_000) {
    const millions = Math.round(people / (people >= 9_950_000 ? 1e6 : 1e5)) / (people >= 9_950_000 ? 1 : 10);
    return `${format(millions, 1)} ${locale === "de" ? (millions === 1 ? "Million" : "Millionen") : "million"}`;
  }
  const step = people >= 100_000 ? 10_000 : people >= 10_000 ? 1000 : 100;
  return format(Math.max(step, Math.round(people / step) * step));
}
