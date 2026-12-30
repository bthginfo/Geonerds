import { angleBetween, toVec3, type LatLng } from "@/components/globe/math";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { BOWLS } from "./plan";
import { nextPowder } from "./powders";

/** What a throw is worth and what happens to the bowls. Knows nothing about drawing, clocks or React. */

/** Points before the level's factor. */
export const HIT = 100, SECOND = 50, NEAR = 20;
/** Every further hit without turning the globe adds this much, up to the limit. */
export const VIEW_STEP = 25, VIEW_LIMIT = 100;
/** The globe counts as not turned while its middle stays within this angle (radians), so a shaky finger does no harm. */
export const VIEW_SLACK = (8 * Math.PI) / 180;

/** When a bowl has run out, the others last at least this long, so that they never go together. */
export const GRACE = 8;

export interface Rules {
  /** A miss this close to the country (km) still counts as nearly right. */
  near: number;
  /** Seconds until the powder has run out of a bowl; Infinity for never. */
  seconds: number;
  /** After a first miss: which way to go, and how far. */
  way: boolean;
  distance: boolean;
  /** The bowls name the continent. */
  continent: boolean;
}
export const RULES: Record<Difficulty, Rules> = {
  easy: { near: 1200, seconds: Infinity, way: true, distance: true, continent: true },
  medium: { near: 700, seconds: Infinity, way: true, distance: false, continent: false },
  hard: { near: 400, seconds: 45, way: false, distance: false, continent: false },
};

/** Most points one country can bring, and most points for a country that was missed. */
export const maxPoints = (difficulty: Difficulty) => (HIT + VIEW_LIMIT) * DIFFICULTY_MULTIPLIER[difficulty];
export const maxMissPoints = (difficulty: Difficulty) => NEAR * DIFFICULTY_MULTIPLIER[difficulty];

export interface Bowl {
  /** Position of the country in the run. */
  round: number;
  code: string;
  powder: number;
  /** Throws used up so far, 0 or 1. */
  thrown: number;
  /** One of them was nearly right. */
  near: boolean;
  /** Seconds left; Infinity without a limit. */
  left: number;
  /** What the first throw hit, null for the sea. */
  picked?: string | null;
}

export type End = "first" | "second" | "near" | "missed" | "late";
export interface Done { round: number; code: string; powder: number; end: End; good: boolean; points: number; /** Points among them for hits from the same view. */ extra: number; /** Hits from the same view, this one included. */ views: number; picked?: string | null }

export interface RunState {
  difficulty: Difficulty;
  codes: readonly string[];
  /** Next country to move up. */
  next: number;
  bowls: readonly (Bowl | null)[];
  /** Index of the bowl in hand. */
  active: number;
  /** Where the globe faced at the first of the latest hits, and how many there were since. */
  view: { at: LatLng; hits: number } | null;
  done: readonly Done[];
  timed: boolean;
  order: readonly number[];
}

/** Where a throw came down. */
export interface Landing {
  /** Key of the land that was hit, null for the sea. */
  hit: string | null;
  good: boolean;
  /** Distance to the country that was called. */
  km: number;
}

export type Closeness = (a: string, b: string) => number;

function fill(state: RunState, slot: number, closeness: Closeness): RunState {
  const code = state.codes[state.next], bowls = [...state.bowls];
  if (!code) { bowls[slot] = null; return { ...state, bowls }; }
  const open = bowls.flatMap((bowl, i) => (bowl && i !== slot ? [bowl] : []));
  const nearby = [...open, ...state.done].map((other) => ({ powder: other.powder, closeness: closeness(code, other.code) }));
  bowls[slot] = { round: state.next, code, powder: nextPowder(open.map((bowl) => bowl.powder), nearby, [...state.order.slice(state.next % state.order.length), ...state.order.slice(0, state.next % state.order.length)]), thrown: 0, near: false, left: state.timed ? RULES[state.difficulty].seconds : Infinity };
  return { ...state, bowls, next: state.next + 1 };
}

export function startRun(codes: readonly string[], order: readonly number[], difficulty: Difficulty, practice: boolean, closeness: Closeness): RunState {
  let state: RunState = { difficulty, codes, next: 0, bowls: Array.from({ length: Math.min(BOWLS, codes.length) }, () => null), active: 0, view: null, done: [], timed: !practice && RULES[difficulty].seconds < Infinity, order };
  for (let slot = 0; slot < state.bowls.length; slot++) state = fill(state, slot, closeness);
  return state;
}

export const isOver = (state: RunState) => state.done.length >= state.codes.length;

/** The next full bowl to the right, or the same one if it is full again and no other is. */
function nextActive(bowls: readonly (Bowl | null)[], from: number): number {
  for (let step = 1; step <= bowls.length; step++) { const slot = (from + step) % bowls.length; if (bowls[slot]) return slot; }
  return from;
}

/** Takes another bowl in hand. */
export const choose = (state: RunState, slot: number): RunState => (state.bowls[slot] ? { ...state, active: slot } : state);

export const sameView = (a: LatLng, b: LatLng) => angleBetween(toVec3(a.lat, a.lng), toVec3(b.lat, b.lng)) <= VIEW_SLACK;

/** Extra points of the next hit if the globe stays as it is. */
export const viewBonus = (hitsBefore: number) => Math.min(VIEW_LIMIT, hitsBefore * VIEW_STEP);

export interface Outcome { kind: "hit" | "again" | "gone"; near: boolean; bowl: Bowl; done?: Done; state: RunState }

function empty(state: RunState, slot: number, bowl: Bowl, end: End, landing: Landing | null, view: RunState["view"], extra: number, closeness: Closeness): { done: Done; state: RunState } {
  const base = { first: HIT, second: SECOND, near: NEAR, missed: 0, late: 0 }[end], good = end === "first" || end === "second";
  const picked = good ? undefined : landing ? landing.hit : bowl.picked;
  const factor = DIFFICULTY_MULTIPLIER[state.difficulty];
  const done: Done = { round: bowl.round, code: bowl.code, powder: bowl.powder, end, good, points: Math.round((base + extra) * factor), extra: Math.round(extra * factor), views: good && view ? view.hits : 0, picked };
  const next = fill({ ...state, done: [...state.done, done], view }, slot, closeness);
  return { done, state: { ...next, active: state.active === slot ? nextActive(next.bowls, slot) : state.active } };
}

/** One throw from a bowl. `facing` is where the globe faced when the powder left the hand. */
export function throwFrom(state: RunState, slot: number, landing: Landing, facing: LatLng, closeness: Closeness): Outcome | null {
  const bowl = state.bowls[slot];
  if (!bowl) return null;
  if (landing.good) {
    const held = state.view && sameView(state.view.at, facing) ? state.view : null;
    const view = held ? { at: held.at, hits: held.hits + 1 } : { at: facing, hits: 1 };
    const { done, state: next } = empty(state, slot, bowl, bowl.thrown ? "second" : "first", landing, view, viewBonus(view.hits - 1), closeness);
    return { kind: "hit", near: false, bowl, done, state: next };
  }
  const near = landing.km <= RULES[state.difficulty].near;
  if (!bowl.thrown) {
    const bowls = [...state.bowls];
    bowls[slot] = { ...bowl, thrown: 1, near, picked: landing.hit };
    return { kind: "again", near, bowl, state: { ...state, bowls } };
  }
  const { done, state: next } = empty(state, slot, bowl, near || bowl.near ? "near" : "missed", landing, state.view, 0, closeness);
  return { kind: "gone", near, bowl, done, state: next };
}

/** Lets time pass. At most one bowl runs out at a time. */
export function passTime(state: RunState, seconds: number, busy: readonly number[], closeness: Closeness): { state: RunState; gone: { slot: number; outcome: Outcome } | null } {
  if (!state.timed) return { state, gone: null };
  const bowls = state.bowls.map((bowl, slot) => (bowl && !busy.includes(slot) ? { ...bowl, left: Math.max(0, bowl.left - seconds) } : bowl));
  const slot = bowls.findIndex((bowl, i) => bowl && bowl.left <= 0 && !busy.includes(i)), bowl = bowls[slot];
  if (!bowl) return { state: { ...state, bowls }, gone: null };
  const rest = bowls.map((other, i) => (other && i !== slot ? { ...other, left: Math.max(GRACE, other.left) } : other));
  const { done, state: next } = empty({ ...state, bowls: rest }, slot, bowl, bowl.near ? "near" : "late", null, state.view, 0, closeness);
  return { state: next, gone: { slot, outcome: { kind: "gone", near: bowl.near, bowl, done, state: next } } };
}
