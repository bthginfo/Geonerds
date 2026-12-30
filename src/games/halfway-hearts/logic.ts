import { angleBetween, cross, distanceKm, EARTH_RADIUS_KM, normalize, rotateAround, slerp, toLatLng, toVec3, wrapLng, type LatLng } from "@/components/globe/math";
import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { CITIES, type City } from "./cities";
import { COUPLES, type Couple } from "./couples";
import { EQUATOR_REACH_KM, reachOf } from "./scoring";

/** Couples per run; the bear and the penguin come on top, or an eighth couple. */
export const COUPLES_PER_RUN = 7;
export const ROUNDS_PER_RUN = COUPLES_PER_RUN + 1;
export const POLES = "poles";
/** So many other rounds pass before the two poles meet again: four runs. */
export const POLES_REST = 32;

export interface Way {
  km: number;
  /** Exactly as far from one as from the other, on the shortest way. */
  middle: LatLng;
}

export interface View {
  at: LatLng;
  /** Radius around it that has to fit on the screen, in radians; the whole globe without it. */
  span?: number;
}

export interface Round extends Way {
  key: string;
  /** Null when the two come from the poles. */
  couple: Couple | null;
  a: LatLng;
  b: LatLng;
  /** Kilometres around the middle that count as right. */
  reach: number;
  /** Which of the two stands on the globe while the player thinks. */
  marked: readonly [boolean, boolean];
  /** First look at the globe. It never has the middle in its centre. */
  view: View;
}

export const coupleKey = (couple: Couple) => `${couple.a}+${couple.b}`;
export const citiesOf = (couple: Couple): [City, City] => [CITIES[couple.a], CITIES[couple.b]];

export function wayBetween(a: LatLng, b: LatLng): Way {
  return { km: distanceKm(a, b), middle: toLatLng(slerp(toVec3(a.lat, a.lng), toVec3(b.lat, b.lng), 0.5)) };
}

const wayOf = new Map(COUPLES.map((couple) => [couple, wayBetween(...citiesOf(couple))]));
export const wayOfCouple = (couple: Couple): Way => wayOf.get(couple)!;

/** Does the shortest way lead through the Arctic or the Antarctic, or over the date line? */
export function isDetour(couple: Couple): boolean {
  const [a, b] = citiesOf(couple), from = toVec3(a.lat, a.lng), to = toVec3(b.lat, b.lng);
  if (Math.abs(a.lng - b.lng) > 180) return true;
  return Array.from({ length: 41 }, (_, i) => toLatLng(slerp(from, to, i / 40)).lat).some((lat) => Math.abs(lat) > 66);
}

/** How many couples come from which distances. They are asked from near to far. */
export const LEVELS: Record<Difficulty, readonly { from: number; to: number; count: number }[]> = {
  easy: [{ from: 0, to: 1600, count: 2 }, { from: 1600, to: 4600, count: 3 }, { from: 4600, to: 7500, count: 2 }],
  medium: [{ from: 2500, to: 5300, count: 2 }, { from: 5300, to: 8500, count: 3 }, { from: 8500, to: 11500, count: 2 }],
  hard: [{ from: 7500, to: 9600, count: 2 }, { from: 9600, to: 12500, count: 3 }, { from: 12500, to: Infinity, count: 2 }],
};

const ARAB = new Set(["DZA", "EGY", "IRQ", "JOR", "LBN", "MAR", "QAT", "SAU", "ARE", "TUN"]);
export const hasArabCity = (couple: Couple) => citiesOf(couple).some((city) => ARAB.has(city.cca3));

/** Middles of one run lie at least this far apart, so that no two rounds have the same answer. */
const MIDDLES_APART_KM = 450;
const MAX_PER_COUNTRY = 3;

function fits(couple: Couple, run: readonly Couple[]): boolean {
  if (run.some((other) => [other.a, other.b].some((id) => id === couple.a || id === couple.b))) return false;
  if (run.some((other) => distanceKm(wayOfCouple(other).middle, wayOfCouple(couple).middle) < MIDDLES_APART_KM)) return false;
  return citiesOf(couple).every(({ cca3 }) => run.filter((other) => citiesOf(other).some((city) => city.cca3 === cca3)).length < MAX_PER_COUNTRY);
}

const TRIES = 60;
const nearToFar = (run: Couple[]) => run.sort((x, y) => wayOfCouple(x).km - wayOfCouple(y).km);

/** Couples of the level's distances: no city twice, several countries, always some with an Arab city. More than seven add to the longest ways. */
export function pickCouples(difficulty: Difficulty, random: () => number, recent?: Recent, total = COUPLES_PER_RUN): Couple[] {
  const bands = LEVELS[difficulty].map((band, i, { length }) => ({
    count: band.count + (i === length - 1 ? total - COUPLES_PER_RUN : 0),
    pool: COUPLES.filter((couple) => { const { km } = wayOfCouple(couple); return km >= band.from && km < band.to; }),
  }));
  const missed = new Set(recent?.missed), mistakes = bands.flatMap((band) => band.pool).filter((couple) => missed.has(coupleKey(couple)));
  let best: Couple[] = [], bestScore = -1;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    // The memory fades from try to try: rather a couple from some time ago than a run without variety.
    const memory = recent && { missed: [], seen: recent.seen.slice(Math.floor((recent.seen.length * attempt) / TRIES)) };
    // One old mistake comes back.
    const back = pickFresh(mistakes, coupleKey, 1, random), run = [...back];
    for (const { pool, count } of bands) {
      for (let i = back.filter((couple) => pool.includes(couple)).length; i < count; i++) run.push(...pickFresh(pool.filter((couple) => fits(couple, run)), coupleKey, 1, random, memory));
    }
    const arab = run.filter(hasArabCity).length;
    if (run.length === total && arab >= 2 && (difficulty !== "hard" || run.filter(isDetour).length >= 3)) return nearToFar(run);
    const score = run.length * 10 + Math.min(2, arab);
    if (score > bestScore) { best = run; bestScore = score; }
  }
  return nearToFar(best);
}

/** A look at both cities from somewhere beside their way: nobody finds the middle by tapping the centre of the screen. */
function lookAtBoth(a: LatLng, b: LatLng, random: () => number): View {
  const from = toVec3(a.lat, a.lng), to = toVec3(b.lat, b.lng), angle = angleBetween(from, to);
  const t = 0.2 + random() * 0.14, on = slerp(from, to, random() < 0.5 ? t : 1 - t);
  const along = normalize(cross(normalize(cross(from, to)), on));
  const at = rotateAround(on, along, angle * (0.07 + random() * 0.12) * (random() < 0.5 ? 1 : -1));
  return { at: toLatLng(at), span: Math.max(angleBetween(at, from), angleBetween(at, to)) * 1.22 };
}

/** The whole globe from somewhere, but never with the middle close to the centre. */
function lookAway({ middle }: Way, reach: number, look: () => LatLng): View {
  let at = look();
  for (let i = 0; i < 20 && distanceKm(at, middle) < reach + 700; i++) at = look();
  return { at };
}

/** The marked city on the near side of the globe. */
function lookNear(city: LatLng, random: () => number): LatLng {
  const lng = wrapLng(city.lng + (12 + random() * 16) * (random() < 0.5 ? 1 : -1));
  return { lat: Math.max(-38, Math.min(42, city.lat * 0.7 + (random() - 0.5) * 16)), lng };
}

export function createRounds(difficulty: Difficulty, seed: string, recent?: Recent): Round[] {
  const random = createSeededRandom(`${seed}:halfway-hearts:${difficulty}`);
  // The bear and the penguin are a riddle only once: for the next runs an eighth couple takes their place.
  const known = recent?.seen.slice(-POLES_REST).includes(POLES) ?? false;
  const rounds = pickCouples(difficulty, random, recent, known ? ROUNDS_PER_RUN : COUPLES_PER_RUN).map((couple): Round => {
    // Either of the two may stand on the left.
    const shown: Couple = random() < 0.5 ? couple : { ...couple, a: couple.b, b: couple.a };
    const [a, b] = citiesOf(shown), way = wayOfCouple(couple), reach = reachOf(way.km), first = random() < 0.5;
    return {
      key: coupleKey(couple), couple: shown, a, b, ...way, reach,
      marked: difficulty === "easy" ? [true, true] : difficulty === "medium" ? [first, !first] : [false, false],
      view: difficulty === "easy" ? lookAtBoth(a, b, random)
        : lookAway(way, reach, () => (difficulty === "medium" ? lookNear(first ? a : b, random) : { lat: 12 + random() * 16, lng: random() * 360 - 180 })),
    };
  });
  return known ? rounds : [...rounds, polesRound(random)];
}

/** From pole to pole every point of the equator is the middle. */
function polesRound(random: () => number): Round {
  const lng = Math.round(random() * 360 - 180);
  return {
    key: POLES, couple: null, a: { lat: 90, lng: 0 }, b: { lat: -90, lng: 0 }, km: Math.PI * EARTH_RADIUS_KM, middle: { lat: 0, lng }, reach: EQUATOR_REACH_KM, marked: [true, true],
    view: { at: { lat: (20 + random() * 10) * (random() < 0.5 ? 1 : -1), lng } },
  };
}
