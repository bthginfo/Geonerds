import { describe, expect, it } from "vitest";
import type { Difficulty } from "@/lib/types";
import {
  GUESS_STEPS, MAX_RATIO, MIN_RATIO, ROUNDS, SIZE_COUNTRIES, bestStreak, buildSizeRun, deception, fillLevels, formatRatio, isClose,
  relativeError, ringsArea, ringsBounds, roundAccuracy, roundPoints, shareBars, sizeShape,
} from "./generator";
import { SIZE_UP_MESSAGES } from "./messages";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

describe("size-up shapes", () => {
  it("draws every country with exactly its published area at true size", () => {
    expect(SIZE_COUNTRIES.length).toBeGreaterThan(90);
    for (const c of SIZE_COUNTRIES) {
      const shape = sizeShape(c.cca3);
      expect(Math.abs(ringsArea(shape.trueSize) / c.area - 1), c.cca3).toBeLessThan(1e-6);
      expect(shape.mercator.map((r) => r.length)).toEqual(shape.trueSize.map((r) => r.length));
      expect(shape.mercator.flatMap((r) => [...r]).every(Number.isFinite)).toBe(true);
      // The simplified outline must not wrap around the date line.
      expect(ringsBounds(shape.mercator).width, c.cca3).toBeLessThan(16_000);
    }
  });
  it("exaggerates high latitudes like a Mercator map and leaves the equator alone", () => {
    expect(sizeShape("CAN").inflation).toBeGreaterThan(3.5);
    expect(sizeShape("NOR").inflation).toBeGreaterThan(4);
    expect(sizeShape("COD").inflation).toBeLessThan(1.05);
  });
  it("leaves out countries whose area hinges on a dispute", () => {
    const codes = new Set(SIZE_COUNTRIES.map((c) => c.cca3));
    for (const code of ["RUS", "UKR", "CHN", "IND", "PAK", "TWN", "PSE", "ISR", "MAR", "SRB", "SOM", "SDN", "EGY", "CYP"]) expect(codes.has(code), code).toBe(false);
  });
});

describe("size-up runs", () => {
  it("is deterministic and differs between seeds", () => {
    const key = (seed: string) => buildSizeRun("medium", seed).map((r) => r.small.cca3 + r.large.cca3).join();
    expect(key("a")).toBe(key("a"));
    expect(key("a")).not.toBe(key("b"));
  });
  it("deals valid, varied and surprising rounds for 250 seeds per difficulty", () => {
    const started = performance.now();
    for (const difficulty of DIFFICULTIES) {
      for (let i = 0; i < 250; i++) {
        const run = buildSizeRun(difficulty, `s${i}`);
        expect(run).toHaveLength(ROUNDS);
        expect(new Set(run.flatMap((r) => [r.small.cca3, r.large.cca3])).size).toBe(ROUNDS * 2);
        for (const r of run) {
          expect(r.ratio).toBeCloseTo(r.large.area / r.small.area, 9);
          expect(r.ratio).toBeGreaterThanOrEqual(MIN_RATIO);
          expect(r.ratio).toBeLessThanOrEqual(MAX_RATIO);
        }
        expect(run.filter((r) => deception(r) >= 1.5).length).toBeGreaterThanOrEqual(2);
      }
    }
    expect((performance.now() - started) / 750).toBeLessThan(50);
  });
});

describe("size-up answers", () => {
  it("offers a slider stop close to every possible ratio", () => {
    for (let r = MIN_RATIO; r <= MAX_RATIO; r *= 1.01) {
      expect(Math.min(...GUESS_STEPS.map((g) => relativeError(g, r)))).toBeLessThan(0.05);
    }
    expect([...GUESS_STEPS].sort((a, b) => a - b)).toEqual(GUESS_STEPS);
    expect(GUESS_STEPS.at(-1)).toBeGreaterThan(MAX_RATIO);
  });
  it("scores by relative error, symmetrically, never negative", () => {
    expect(roundAccuracy(5, 5)).toBe(1000);
    expect(roundAccuracy(10, 5)).toBe(roundAccuracy(2.5, 5));
    expect(roundAccuracy(40, 20)).toBe(roundAccuracy(4, 2));
    expect(roundAccuracy(6, 5)).toBeGreaterThan(roundAccuracy(8, 5));
    expect(roundAccuracy(60, 1.2)).toBe(0);
    expect(roundPoints(5, 5, "hard")).toBe(2000);
    expect(isClose(6.25, 5)).toBe(true);
    expect(isClose(6.4, 5)).toBe(false);
  });
  it("splits a shape by area, not by height", () => {
    // Triangle with its base at the bottom: a quarter of the area is the lowest ~13.4 %.
    const level = fillLevels([Float64Array.from([0, 0, 10, 100, -10, 100])]);
    expect(level(0)).toBe(100);
    expect(level(1)).toBe(0);
    expect(level(0.25)).toBeCloseTo(100 * Math.sqrt(0.75), 0);
  });
  it("formats, streaks and shares", () => {
    expect(formatRatio(5.24, "de")).toBe("5,2");
    expect(formatRatio(23.4, "en")).toBe("23");
    expect(bestStreak([true, true, false, true])).toBe(2);
    expect(shareBars([0, 1000, 500])).toHaveLength(3);
  });
  it("has the same strings in both languages", () => {
    expect(Object.keys(SIZE_UP_MESSAGES.de).sort()).toEqual(Object.keys(SIZE_UP_MESSAGES.en).sort());
    expect(SIZE_UP_MESSAGES.en["games.size-up.short"].length).toBeLessThanOrEqual(90);
    expect(SIZE_UP_MESSAGES.de["games.size-up.short"].length).toBeLessThanOrEqual(90);
  });
});
