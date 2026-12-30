import type { Ghost } from "./ghosts";
import { oilFor } from "./points";

/** One ghost: which countries were tapped and what came of it. */

/** What the last tap was: a country it needs, a wrong one, one that belonged to it but is not asked for, or one tapped before. */
export type Tap = { kind: "found" | "wrong" | "also" | "again"; code: string };

export interface Turn {
  ghost: Ghost;
  /** Practice has no end to the oil. */
  practice: boolean;
  found: readonly string[];
  wrong: readonly string[];
  /** Tapped countries that belonged to it but are not needed. */
  also: readonly string[];
  /** Counts the taps, so that the same tap twice is still something new. */
  taps: number;
  last: Tap | null;
  end: "home" | "lost" | null;
}

export const startTurn = (ghost: Ghost, practice: boolean): Turn => ({ ghost, practice, found: [], wrong: [], also: [], taps: 0, last: null, end: null });

export const oilLeft = (turn: Turn) => Math.max(0, oilFor(turn.ghost) - turn.wrong.length);
export const missing = (turn: Turn) => turn.ghost.today.filter((code) => !turn.found.includes(code));

/** Right means: home before the lantern would have gone out. */
export const isGood = (turn: Turn) => turn.end === "home" && turn.wrong.length < oilFor(turn.ghost);

export function tapLand(turn: Turn, code: string): Turn {
  if (turn.end) return turn;
  const next = { ...turn, taps: turn.taps + 1 };
  if (turn.found.includes(code) || turn.wrong.includes(code)) return { ...next, last: { kind: "again", code } };
  if (turn.ghost.also?.includes(code)) return { ...next, also: [...new Set([...turn.also, code])], last: { kind: "also", code } };
  if (turn.ghost.today.includes(code)) {
    const found = [...turn.found, code];
    return { ...next, found, last: { kind: "found", code }, end: found.length === turn.ghost.today.length ? "home" : null };
  }
  const wrong = [...turn.wrong, code];
  return { ...next, wrong, last: { kind: "wrong", code }, end: !turn.practice && wrong.length >= oilFor(turn.ghost) ? "lost" : null };
}
