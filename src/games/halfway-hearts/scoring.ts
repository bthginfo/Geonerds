import { distanceKm, EARTH_RADIUS_KM, type LatLng } from "@/components/globe/math";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { streakBonus } from "@/games/season-kit";

/** Points for a heart, before level and streak. */
export const FULL = 100;
/** A heart counts as right when it lands within this share of the way. */
export const REACH_SHARE = 0.1;
/** Neighbouring cities still leave room for a fingertip. */
const MIN_REACH_KM = 45;
/** Everybody agrees that a heart this close, as a share of the reach, sits in the middle. */
const SPOT = 0.3;
/** Nothing is left at four times the reach. */
const LOST = 4;
/** From pole to pole the middle is a whole circle, so the reach is fixed: a little more than five degrees. */
export const EQUATOR_REACH_KM = 600;

export const reachOf = (wayKm: number) => Math.max(MIN_REACH_KM, wayKm * REACH_SHARE);

export interface Verdict {
  /** Kilometres between the heart and the true middle. */
  km: number;
  good: boolean;
  /** As good as exact. */
  spot: boolean;
  /** 0 to 100, falling smoothly with the distance. */
  points: number;
}

export function judge(km: number, reachKm: number): Verdict {
  const off = km / reachKm;
  const points = off <= SPOT ? FULL : off >= LOST ? 0 : Math.round(FULL * (1 - (off - SPOT) / (LOST - SPOT)) ** 2);
  return { km, good: off <= 1, spot: off <= SPOT, points };
}

export const judgeHeart = (heart: LatLng, middle: LatLng, reachKm: number) => judge(distanceKm(heart, middle), reachKm);

/** Every point on the equator is halfway from pole to pole. */
export const judgePoles = (heart: LatLng) => judge(Math.abs(heart.lat) * (Math.PI / 180) * EARTH_RADIUS_KM, EQUATOR_REACH_KM);

/** What a round is worth: closeness, plus the streak for a right one, times the level. */
export function roundPoints(verdict: Verdict, difficulty: Difficulty, streakBefore: number): number {
  return Math.round((verdict.points + (verdict.good ? streakBonus(streakBefore) : 0)) * DIFFICULTY_MULTIPLIER[difficulty]);
}

/** The most a single round can bring: 150 or 66 points times the level. The server checks results against this. */
export const maxRight = (difficulty: Difficulty) => (FULL + 50) * DIFFICULTY_MULTIPLIER[difficulty];
export const maxMissed = (difficulty: Difficulty) => 66 * DIFFICULTY_MULTIPLIER[difficulty];
