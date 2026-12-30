import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { makeRounds } from "./rounds";
import { difference, gradeOf, guessPoints, pickPoints, TOLERANCE } from "./score";

const FACTOR = { easy: 1, medium: 1.5, hard: 2 };

describe("the points", () => {
  it("fall with every minute and never leave their limits", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const streak of [0, 1, 3, 5, 9]) {
      let before = Infinity;
      for (let off = 0; off <= 1440; off++) {
        const points = guessPoints(difficulty, off, streak);
        expect(points).toBeLessThanOrEqual(before);
        expect(points).toBeGreaterThanOrEqual(0);
        expect(points).toBeLessThanOrEqual((off <= TOLERANCE[difficulty] ? 200 : 79) * FACTOR[difficulty]);
        before = points;
      }
      expect(pickPoints(difficulty, true, streak)).toBeLessThanOrEqual(200 * FACTOR[difficulty]);
      expect(pickPoints(difficulty, false, streak)).toBe(0);
    }
  });

  it("reach their maximum only for an exact guess in a long streak", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      expect(guessPoints(difficulty, 0, 5)).toBe(200 * FACTOR[difficulty]);
      expect(guessPoints(difficulty, 0, 50)).toBe(200 * FACTOR[difficulty]);
      expect(guessPoints(difficulty, TOLERANCE[difficulty] + 1, 9)).toBeGreaterThan(0);
    }
  });

  it("add up to these maxima for a whole run without a single mistake", () => {
    // The server's rules lean on these numbers.
    const best = Object.fromEntries(DIFFICULTIES_FOR_TEST.map((difficulty) => [difficulty, makeRounds("a perfect run", difficulty).reduce((sum, round, streak) => sum + (round.kind === "wreath" ? guessPoints(difficulty, 0, streak) : pickPoints(difficulty, true, streak)), 0)]));
    expect(best).toEqual({ easy: 1550, medium: 2325, hard: 3500 });
    const missed = Object.fromEntries(DIFFICULTIES_FOR_TEST.map((difficulty) => [difficulty, guessPoints(difficulty, TOLERANCE[difficulty] + 1, 9)]));
    expect(missed).toEqual({ easy: 79, medium: 116, hard: 138 });
  });

  it("are stricter on every level", () => {
    for (const off of [10, 25, 40, 70]) expect(guessPoints("easy", off, 0) / 1).toBeGreaterThan(guessPoints("hard", off, 0) / 2);
    expect(TOLERANCE.easy).toBeGreaterThan(TOLERANCE.medium);
    expect(TOLERANCE.medium).toBeGreaterThan(TOLERANCE.hard);
  });

  it("compare whole minutes, as the player sees them", () => {
    expect(difference(845, 844.6)).toBe(0);
    expect(difference(1010, 1015.4)).toBe(5);
    expect(gradeOf("hard", 5)).toBe("exact");
    expect(gradeOf("hard", 6)).toBe("close");
    expect(gradeOf("hard", 30)).toBe("good");
    expect(gradeOf("hard", 31)).toBe("off");
    expect(gradeOf("easy", 60)).toBe("good");
  });
});
