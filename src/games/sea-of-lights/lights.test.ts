import { describe, expect, it } from "vitest";
import { createSeededRandom } from "@/lib/random";
import { BOARDS } from "./boards";
import { neighboursOn } from "./generator";
import { bit, brightens, countBits, effectOf, has, members, solverFor, switchesOf } from "./lights";

/** The slow way: every set of taps there is. */
function byHand(switches: readonly number[]): Map<number, number> {
  const least = new Map<number, number>();
  for (let taps = 0; taps < 1 << switches.length; taps++) {
    const dark = effectOf(switches, members(taps)), size = countBits(taps);
    if (size < (least.get(dark) ?? Infinity)) least.set(dark, size);
  }
  return least;
}

describe("lamps that switch their neighbours", { timeout: 60_000 }, () => {
  it("turns a country and exactly its neighbours", () => {
    const switches = switchesOf([[1], [0, 2], [1]]);
    expect(switches.map(members)).toEqual([[0, 1], [0, 1, 2], [1, 2]]);
    expect(effectOf(switches, [0, 0])).toBe(0);
    expect(members(effectOf(switches, [0, 2]))).toEqual([0, 2]);
  });

  it("finds the shortest way for every state of every board that has one", () => {
    for (const board of BOARDS.filter((item) => item.codes.length <= 10)) {
      const switches = switchesOf(neighboursOn(board)), solver = solverFor(switches), least = byHand(switches);
      for (let dark = 0; dark < 1 << switches.length; dark++) expect(solver.par(dark), `${board.id} ${dark}`).toBe(least.get(dark) ?? Infinity);
    }
  });

  it("returns every shortest solution of random starts, and each one works", () => {
    const random = createSeededRandom("shortest");
    for (const board of BOARDS) {
      const switches = switchesOf(neighboursOn(board)), solver = solverFor(switches), size = switches.length;
      for (const set of solver.idle) expect(effectOf(switches, members(set))).toBe(0);
      for (let round = 0; round < 8; round++) {
        const taps = switches.map((_, index) => index).filter(() => random() < 0.5), dark = effectOf(switches, taps), found = solver.shortest(dark);
        expect(new Set(found).size).toBe(found.length);
        expect(countBits(found[0])).toBeLessThanOrEqual(taps.length);
        for (const set of found) { expect(effectOf(switches, members(set))).toBe(dark); expect(countBits(set)).toBe(countBits(found[0])); }
      }
      // Lamps that switch their neighbours can always all be lit from complete darkness.
      expect(solver.par(bit(size) - 1)).toBeLessThanOrEqual(size);
    }
  });

  it("knows whether it can get brighter with every tap", () => {
    const switches = switchesOf([[1], [0, 2], [1]]);
    expect(brightens(switches, 0b111, 0b010)).toBe(true);
    expect(brightens(switches, 0b101, 0b101)).toBe(false);
    expect(has(0b101, 1)).toBe(false);
  });
});
