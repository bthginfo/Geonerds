import { getCountryByCca3 } from "@/data/countries";
import type { Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import type { Difficulty } from "@/lib/types";
import { shuffle } from "@/lib/utils";
import { BOARDS, boardKey, type Board } from "./boards";
import { bit, brightens, countBits, effectOf, solverFor, switchesOf, type Bits } from "./lights";

export interface Round {
  /** Also the key of the question in the list of results. */
  key: string;
  board: Board;
  /** For every country the indexes of its neighbours on the board. */
  neighbours: number[][];
  /** What one tap turns over. */
  switches: Bits[];
  /** Lamps that are out at the start. */
  dark: Bits;
  /** Taps needed at least. */
  par: number;
}

interface Slot {
  size: [number, number];
  par: [number, number];
  /** "night": every lamp is out. "rising": it can be solved so that every tap makes it brighter. */
  start?: "night" | "rising";
}

/** Every run opens in complete darkness, then the maps and the shortest ways grow. */
export const PLAN: Record<Difficulty, readonly Slot[]> = {
  easy: [
    { size: [5, 7], par: [1, 1], start: "night" },
    { size: [5, 6], par: [2, 2], start: "rising" },
    { size: [5, 6], par: [2, 2], start: "rising" },
    { size: [6, 7], par: [2, 2] },
    { size: [6, 7], par: [3, 3], start: "rising" },
    { size: [7, 8], par: [3, 3], start: "rising" },
  ],
  medium: [
    { size: [5, 7], par: [2, 2], start: "night" },
    { size: [6, 6], par: [3, 3] },
    { size: [6, 7], par: [3, 3] },
    { size: [7, 8], par: [4, 4] },
    { size: [8, 9], par: [4, 4] },
    { size: [8, 10], par: [5, 5] },
  ],
  hard: [
    { size: [6, 8], par: [3, 4], start: "night" },
    { size: [8, 9], par: [4, 5] },
    { size: [8, 9], par: [5, 5] },
    { size: [9, 10], par: [5, 6] },
    { size: [10, 12], par: [6, 6] },
    { size: [10, 14], par: [6, 7] },
  ],
};
export const ROUNDS = 6;

export function neighboursOn(board: Board): number[][] {
  return board.codes.map((code) => {
    const borders = getCountryByCca3(code)?.borders ?? [];
    return board.codes.flatMap((other, index) => (borders.includes(other) ? [index] : []));
  });
}

/** Share of the smaller board that lies on the other one too. */
export function overlap(a: Board, b: Board): number {
  return a.codes.filter((code) => b.codes.includes(code)).length / Math.min(a.codes.length, b.codes.length);
}

const inside = (value: number, [least, most]: [number, number]) => value >= least && value <= most;

/** Starts for a slot, from the lit map backwards: some taps, and then the check that there is no shorter way back. */
function start(board: Board, slot: Slot, random: () => number): Pick<Round, "neighbours" | "switches" | "dark" | "par"> | null {
  const neighbours = neighboursOn(board), switches = switchesOf(neighbours), solver = solverFor(switches), size = board.codes.length;
  if (slot.start === "night") {
    const dark = bit(size) - 1, par = solver.par(dark);
    return inside(par, slot.par) ? { neighbours, switches, dark, par } : null;
  }
  const order = [...switches.keys()];
  for (let attempt = 0; attempt < 400; attempt++) {
    const wanted = slot.par[0] + Math.floor(random() * (slot.par[1] - slot.par[0] + 1));
    const dark = effectOf(switches, shuffle(order, random).slice(0, wanted)), best = solver.shortest(dark);
    if (countBits(best[0]) !== wanted || (slot.start === "rising" && !best.some((taps) => brightens(switches, dark, taps)))) continue;
    return { neighbours, switches, dark, par: wanted };
  }
  return null;
}

/** The boards that can take a place of the run. They are the same in every run, so they are looked for once. */
const able = new Map<Slot, readonly Board[]>();
function boardsFor(slot: Slot, place: number): readonly Board[] {
  const known = able.get(slot) ?? BOARDS.filter((board) => inside(board.codes.length, slot.size) && start(board, slot, createSeededRandom(`${board.id}:${place}`)));
  able.set(slot, known);
  return known;
}

/** Can this board stand at this place of the run? Never the same corner of the world twice, and no continent twice in a row. */
function fits(board: Board, place: number, chosen: readonly (Board | undefined)[]): boolean {
  const others = chosen.filter((other) => other !== undefined);
  return others.every((other) => overlap(board, other) <= 0.5)
    && others.filter((other) => other.part === board.part).length < 2
    && chosen[place - 1]?.part !== board.part && chosen[place + 1]?.part !== board.part;
}

/** Six boards. New ones come first; one place may bring back a board that was only solved with a hint. */
export function makeRun(difficulty: Difficulty, seed: string, recent?: Recent): Round[] {
  const random = createSeededRandom(`sea-of-lights:${difficulty}:${seed}`), slots = PLAN[difficulty];
  const seen = new Map(recent?.seen.map((key, index) => [key, index + 1])), missed = new Set(recent?.missed);
  const again = recent ? Math.floor(random() * slots.length) : -1;
  const rank = (board: Board, place: number) => (place === again && missed.has(boardKey(board)) ? -1 : seen.get(boardKey(board)) ?? 0);
  const pools = slots.map((slot, place) => shuffle(boardsFor(slot, place), random).sort((a, b) => rank(a, place) - rank(b, place)));
  // Large boards are rare, so the last place is filled first.
  const chosen: (Board | undefined)[] = slots.map(() => undefined);
  const fill = (place: number): boolean => {
    if (place < 0) return true;
    for (const board of pools[place]) {
      if (!fits(board, place, chosen)) continue;
      chosen[place] = board;
      if (fill(place - 1)) return true;
      chosen[place] = undefined;
    }
    return false;
  };
  fill(slots.length - 1);
  return chosen.flatMap((board, place) => {
    const begun = board && start(board, slots[place], random);
    return begun ? [{ key: boardKey(board), board, ...begun }] : [];
  });
}
