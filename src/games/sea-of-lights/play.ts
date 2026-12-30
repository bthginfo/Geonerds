import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import type { Round } from "./generator";
import { countBits, effectOf, members, solverFor, type Bits } from "./lights";

/** Playing one board: the taps so far, in order. */
export type Taps = readonly number[];

/** Tapping the same country twice in a row takes the tap back, so it does not count. */
export const tap = (taps: Taps, index: number): Taps => (taps.at(-1) === index ? taps.slice(0, -1) : [...taps, index]);
export const darkAfter = (round: Pick<Round, "dark" | "switches">, taps: Taps): Bits => round.dark ^ effectOf(round.switches, taps);
/** Countries that count: tapped an odd number of times. */
export const active = (taps: Taps): Bits => taps.reduce((set, index) => set ^ (1 << index), 0);

/** The next country of a shortest way: back, if the last tap led away from it, else the step that lights most. */
export function hintFor(round: Pick<Round, "dark" | "switches">, taps: Taps): number | null {
  const { shortest, par } = solverFor(round.switches), dark = darkAfter(round, taps), last = taps.at(-1);
  if (!dark) return null;
  if (last !== undefined && par(dark ^ round.switches[last]) <= par(dark)) return last;
  const gain = (index: number) => 2 * countBits(round.switches[index] & dark) - countBits(round.switches[index]);
  const steps = [...new Set(shortest(dark).flatMap(members))];
  return steps.length ? steps.reduce((best, index) => (gain(index) > gain(best) ? index : best)) : null;
}

/** One board while it is played. */
export interface Game {
  taps: Taps;
  /** Where the last change came from; null after a restart. */
  origin: number | null;
  /** Hints asked for so far, and the country the last one still points to. */
  hints: number;
  hint: number | null;
}
export const FRESH: Game = { taps: [], origin: null, hints: 0, hint: null };

export const tapOn = (game: Game, index: number): Game => ({ ...game, taps: tap(game.taps, index), origin: index, hint: null });
export const undo = (game: Game): Game => (game.taps.length ? { ...game, taps: game.taps.slice(0, -1), origin: game.taps.at(-1)!, hint: null } : game);
export const restart = (game: Game): Game => (game.taps.length ? { ...game, taps: [], origin: null, hint: null } : game);
/** Asking again while a hint still stands costs nothing. */
export const askHint = (game: Game, round: Pick<Round, "dark" | "switches">): Game => {
  if (game.hint !== null) return game;
  const hint = hintFor(round, game.taps);
  return hint === null ? game : { ...game, hints: game.hints + 1, hint };
};

export const POINTS = { par: 300, extraTap: 30, hint: 60, least: 60 };

/** Full points for the shortest way without a hint, at least 60 for every map; times the level. */
export function pointsFor(used: number, par: number, hints: number, difficulty: Difficulty): number {
  const plain = POINTS.par - POINTS.extraTap * Math.max(0, used - par) - POINTS.hint * hints;
  return Math.round(Math.max(POINTS.least, plain) * DIFFICULTY_MULTIPLIER[difficulty]);
}
