import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import type { Difficulty } from "@/lib/types";
import { BOARDS, boardKey } from "./boards";
import { PLAN, ROUNDS, makeRun, overlap, type Round } from "./generator";
import { brightens, countBits, effectOf, members, solverFor } from "./lights";

const SEEDS = Array.from({ length: 80 }, (_, index) => `seed-${index}`);
const dealt = new Map<Difficulty, Round[][]>();
/** One run for every seed. */
function runs(level: Difficulty): Round[][] {
  const known = dealt.get(level) ?? SEEDS.map((seed) => makeRun(level, seed));
  dealt.set(level, known);
  return known;
}

describe("a run through the night", { timeout: 60_000 }, () => {
  it.each(DIFFICULTIES_FOR_TEST)("deals six boards that can be solved, with the smallest number of taps (%s)", (level) => {
    for (const run of runs(level)) {
      expect(run).toHaveLength(ROUNDS);
      run.forEach((round, place) => {
        const slot = PLAN[level][place], best = solverFor(round.switches).shortest(round.dark);
        expect(round.dark).toBeGreaterThan(0);
        expect(round.par).toBe(countBits(best[0]));
        for (const taps of best) expect(round.dark ^ effectOf(round.switches, members(taps))).toBe(0);
        expect(round.par).toBeGreaterThanOrEqual(slot.par[0]);
        expect(round.par).toBeLessThanOrEqual(slot.par[1]);
        expect(round.board.codes.length).toBeGreaterThanOrEqual(slot.size[0]);
        expect(round.board.codes.length).toBeLessThanOrEqual(slot.size[1]);
        if (slot.start === "rising") expect(best.some((taps) => brightens(round.switches, round.dark, taps))).toBe(true);
      });
      expect(countBits(run[0].dark), "every run opens in the dark").toBe(run[0].board.codes.length);
    }
  });

  it.each(DIFFICULTIES_FOR_TEST)("never shows the same corner of the world twice (%s)", (level) => {
    for (const run of runs(level)) run.forEach(({ board }, place) => {
      for (const other of run.slice(place + 1)) expect(overlap(board, other.board)).toBeLessThanOrEqual(0.5);
      if (place) expect(board.part).not.toBe(run[place - 1].board.part);
    });
  });

  it("deals the same run for the same seed and different ones otherwise", () => {
    for (const level of DIFFICULTIES_FOR_TEST) {
      expect(makeRun(level, "duel")).toEqual(makeRun(level, "duel"));
      expect(new Set(runs(level).map((run) => JSON.stringify(run.map((round) => [round.key, round.dark])))).size).toBe(SEEDS.length);
      expect(new Set(runs(level).map((run) => run[0].board.id)).size).toBeGreaterThanOrEqual(6);
    }
  });

  it("gets harder within a run and from level to level", () => {
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const levels = DIFFICULTIES_FOR_TEST.map((level) => {
      const all = runs(level), par = (round: Round) => round.par, size = (round: Round) => round.board.codes.length;
      for (const value of [par, size]) expect(mean(all.map((run) => value(run[5])))).toBeGreaterThan(mean(all.map((run) => value(run[0]))));
      return { par: mean(all.flat().map(par)), size: mean(all.flat().map(size)) };
    });
    expect(levels[1].par - levels[0].par).toBeGreaterThan(1);
    expect(levels[2].par - levels[1].par).toBeGreaterThan(1);
    expect(levels[1].size).toBeGreaterThan(levels[0].size + 0.5);
    expect(levels[2].size).toBeGreaterThan(levels[1].size + 1);
  });

  it("brings new boards first and every board sooner or later", () => {
    const met = new Set<string>();
    for (const level of DIFFICULTIES_FOR_TEST) {
      let seen: string[] = [];
      for (let game = 0; game < 40; game++) {
        const keys = makeRun(level, `game-${level}-${game}`, { seen, missed: [] }).map((round) => round.key);
        if (game === 1) expect(keys.filter((key) => seen.includes(key)).length).toBeLessThanOrEqual(2);
        for (const key of keys) met.add(key);
        seen = [...seen.filter((key) => !keys.includes(key)), ...keys];
      }
    }
    expect(met.size).toBe(BOARDS.length);
  });

  it("brings back a board that needed a hint, but hardly ever two", () => {
    const missed = BOARDS.map(boardKey), back = SEEDS.map((seed) => makeRun("medium", seed, { seen: missed.slice(0, 6), missed: missed.slice(0, 6) }).filter((round) => missed.indexOf(round.key) < 6).length);
    expect(back.filter((count) => count > 0).length).toBeGreaterThan(10);
    expect(Math.max(...back)).toBeLessThanOrEqual(2);
  });
});
