import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { puzzleSeed } from "@/games/puzzle-kit";
import { confusableFlags } from "@/games/flags/confusable";
import type { Difficulty } from "@/lib/types";
import {
  SCRATCH_FLAGS_PER_RUN,
  SCRATCH_SPOTS_PER_FLAG,
  buildScratchRun,
  displayPercent,
  flagDistance,
  generateSpots,
  pickDistractors,
  revealedFraction,
  scratchPool,
  scratchScore,
  scratchShareText,
} from "./generator";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

describe("Flag Scratch daily selection", () => {
  it("deals the same five flags for everyone on a UTC date and difficulty", () => {
    const now = new Date("2026-12-13T08:00:00Z");
    const later = new Date("2026-12-13T23:59:00Z");
    for (const difficulty of DIFFICULTIES) {
      const a = buildScratchRun(difficulty, puzzleSeed("flag-scratch", { variant: "daily", difficulty, now }));
      const b = buildScratchRun(difficulty, puzzleSeed("flag-scratch", { variant: "daily", difficulty, now: later }));
      expect(a).toEqual(b);
      expect(a).toHaveLength(SCRATCH_FLAGS_PER_RUN);
      const next = buildScratchRun(difficulty, puzzleSeed("flag-scratch", { variant: "daily", difficulty, now: new Date("2026-12-14T08:00:00Z") }));
      expect(next.map((round) => round.answer.cca3)).not.toEqual(a.map((round) => round.answer.cca3));
    }
  });

  it("is valid across many seeds: five distinct answers from the pool, four distinct options", () => {
    const started = performance.now();
    let runs = 0;
    for (const difficulty of DIFFICULTIES) {
      const pool = new Set(scratchPool(difficulty).map((country) => country.cca3));
      for (let index = 0; index < 200; index++) {
        const run = buildScratchRun(difficulty, `seed-${index}`);
        runs++;
        expect(new Set(run.map((round) => round.answer.cca3)).size).toBe(SCRATCH_FLAGS_PER_RUN);
        for (const round of run) {
          expect(pool.has(round.answer.cca3)).toBe(true);
          expect(round.options).toHaveLength(4);
          expect(new Set(round.options.map((country) => country.cca3)).size).toBe(4);
          expect(new Set(round.options.map((country) => country.name.en)).size).toBe(4);
          expect(new Set(round.options.map((country) => country.name.de)).size).toBe(4);
          expect(round.options.filter((country) => country.cca3 === round.answer.cca3)).toHaveLength(1);
          if (difficulty !== "hard") for (const option of round.options) expect(pool.has(option.cca3)).toBe(true);
          expect(round.spots).toHaveLength(SCRATCH_SPOTS_PER_FLAG);
        }
      }
    }
    expect((performance.now() - started) / runs).toBeLessThan(50);
  });

  it("easy draws only well-known countries; hard includes the obscure tiers", () => {
    expect(scratchPool("easy").every((country) => country.difficulty === 1)).toBe(true);
    expect(scratchPool("hard").some((country) => country.difficulty === 4)).toBe(true);
  });
});

describe("Flag Scratch distractors", () => {
  it("puts curated look-alikes among the options on hard", () => {
    const pool = scratchPool("hard");
    for (const cca3 of ["TCD", "IDN", "NLD", "IRL", "AUS", "SEN", "NOR"]) {
      const answer = getCountryByCca3(cca3)!;
      const options = pickDistractors(answer, pool, "hard", `t-${cca3}`).map((country) => country.cca3);
      expect(options).toHaveLength(3);
      expect(new Set(options).size).toBe(3);
      expect(options).not.toContain(cca3);
      const lookalikes = confusableFlags(cca3);
      expect(options.filter((code) => lookalikes.includes(code)).length).toBeGreaterThanOrEqual(Math.min(1, lookalikes.length));
    }
  });

  it("prefers similar-looking flags over unrelated ones", () => {
    // Tricolours and palettes: Romania is closer to Chad than Japan is.
    expect(flagDistance("td", "ro")).toBeLessThan(flagDistance("td", "jp"));
    expect(flagDistance("id", "mc")).toBeLessThan(flagDistance("id", "br"));
    const pool = scratchPool("medium");
    const answer = getCountryByCca3("ITA")!;
    const picked = pickDistractors(answer, pool, "medium", "x");
    const median = [...pool].map((country) => flagDistance("it", country.flag)).sort((a, b) => a - b)[Math.floor(pool.length / 2)];
    for (const country of picked) expect(flagDistance("it", country.flag)).toBeLessThan(median);
  });
});

describe("Flag Scratch scoring", () => {
  it("follows round(1000 × (1 − revealed)^1.3 × multiplier) with a floor of 50", () => {
    expect(scratchScore(0, true, "easy")).toBe(1000);
    expect(scratchScore(0, true, "medium")).toBe(1500);
    expect(scratchScore(0, true, "hard")).toBe(2000);
    expect(scratchScore(0.2, true, "easy")).toBe(Math.round(1000 * 0.8 ** 1.3));
    expect(scratchScore(0.5, true, "hard")).toBe(Math.round(2000 * 0.5 ** 1.3));
    expect(scratchScore(0.99, true, "easy")).toBe(50);
    expect(scratchScore(1, true, "hard")).toBe(50);
    expect(scratchScore(0.1, false, "hard")).toBe(0);
    expect(scratchScore(Number.NaN, true, "easy")).toBe(50);
  });

  it("drops monotonically as more is revealed", () => {
    let previous = Infinity;
    for (let revealed = 0; revealed <= 1; revealed += 0.05) {
      const points = scratchScore(revealed, true, "medium");
      expect(points).toBeLessThanOrEqual(previous);
      expect(points).toBeGreaterThanOrEqual(50);
      previous = points;
    }
  });
});

describe("Flag Scratch reveal spots", () => {
  it("are deterministic per seed and differ between flags", () => {
    expect(generateSpots("a:FRA", 1.5)).toEqual(generateSpots("a:FRA", 1.5));
    expect(generateSpots("a:FRA", 1.5)).not.toEqual(generateSpots("a:DEU", 1.5));
  });

  it("stay inside the flag with sensible, varied sizes", () => {
    for (let index = 0; index < 300; index++) {
      const ratio = [0.82, 1, 1.5, 2, 2.5][index % 5];
      const spots = generateSpots(`s${index}`, ratio);
      for (const spot of spots) {
        expect(spot.x).toBeGreaterThanOrEqual(0.06);
        expect(spot.x).toBeLessThanOrEqual(0.94);
        expect(spot.y).toBeGreaterThanOrEqual(0.08);
        expect(spot.y).toBeLessThanOrEqual(0.92);
        expect(spot.r).toBeGreaterThanOrEqual(0.045);
        expect(spot.r).toBeLessThanOrEqual(0.11);
      }
      expect(new Set(spots.map((spot) => spot.r.toFixed(3))).size).toBeGreaterThan(5);
    }
  });
});

describe("Flag Scratch coverage", () => {
  function layer(width: number, height: number, clear: (x: number, y: number) => boolean) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[(y * width + x) * 4 + 3] = clear(x, y) ? 0 : 255;
    return data;
  }

  it("measures the uncovered share from alpha, also on a coarse grid", () => {
    expect(revealedFraction(layer(10, 10, () => false), 10, 10)).toBe(0);
    expect(revealedFraction(layer(10, 10, () => true), 10, 10)).toBe(1);
    expect(revealedFraction(layer(10, 10, (x) => x < 3), 10, 10)).toBeCloseTo(0.3);
    expect(revealedFraction(layer(40, 20, (x) => x < 20), 40, 20, 4)).toBeCloseTo(0.5);
    expect(revealedFraction(new Uint8ClampedArray(0), 0, 0)).toBe(0);
  });

  it("formats percentages honestly and builds a spoiler-free share text", () => {
    expect(displayPercent(0)).toBe(0);
    expect(displayPercent(0.001)).toBe(1);
    expect(displayPercent(0.998)).toBe(99);
    expect(displayPercent(1)).toBe(100);
    const text = scratchShareText("GeoNerds Flag Scratch #18 (Medium)", [
      { cca3: "FRA", correct: true, revealed: 0.08, points: 1200 },
      { cca3: "DEU", correct: false, revealed: 0.3, points: 0 },
    ], "1/5 · 1,200");
    expect(text).toBe("GeoNerds Flag Scratch #18 (Medium)\n🟩 8%\n🟥 —\n1/5 · 1,200\ngeo-nerds.com");
    expect(text).not.toContain("FRA");
  });
});
