import { describe, expect, it } from "vitest";
import { updateRecent, type Recent } from "@/games/recent";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { GHOSTS, keyOf } from "./ghosts";
import { maxPoints, oilFor, pointsFor } from "./points";
import { planRun, RUN_LENGTH } from "./run";
import { isGood, missing, oilLeft, startTurn, tapLand } from "./turn";

const SEEDS = Array.from({ length: 300 }, (_, i) => `seed-${i}`);

describe("a run", () => {
  it("has ten different ghosts, no country twice, and ends with a big one", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) {
      const run = planRun(difficulty, seed), boss = run[RUN_LENGTH - 1];
      expect(run).toHaveLength(RUN_LENGTH);
      expect(new Set(run.map((ghost) => ghost.id)).size).toBe(RUN_LENGTH);
      expect(run.filter((ghost) => ghost.boss)).toEqual([boss]);
      const asked = (boss.today.length > 10 ? run.slice(0, -1) : run).flatMap((ghost) => ghost.today);
      expect(new Set(asked).size, `${difficulty} ${seed}`).toBe(asked.length);
      expect(boss.today.length).toBeGreaterThanOrEqual(4);
      expect(boss.level).toBe(difficulty === "hard" ? "hard" : "easy");
      // "The last ghost is the biggest", says the game.
      expect(Math.max(...run.slice(0, -1).map((ghost) => ghost.today.length))).toBeLessThan(boss.today.length);
    }
  });

  it("starts gently, holds broken countries apart and keeps moving around the world", () => {
    let calm = 0;
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) {
      const run = planRun(difficulty, seed);
      expect(run.slice(0, -1).filter((ghost) => ghost.today.length > 1)).toHaveLength(2);
      expect(new Set(run.map((ghost) => ghost.region)).size).toBeGreaterThanOrEqual(6);
      if (run[0].today.length === 1 && run[0].ask === "name" && run.every((ghost, i) => !i || ghost.region !== run[i - 1].region)) calm++;
    }
    expect(calm).toBe(SEEDS.length * 3);
  });

  it("is the same for the same seed and different for others", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      expect(planRun(difficulty, "duel")).toEqual(planRun(difficulty, "duel"));
      const met = new Set(SEEDS.map((seed) => planRun(difficulty, seed).map((ghost) => ghost.id).join()));
      expect(met.size).toBeGreaterThan(SEEDS.length * 0.98);
    }
  });

  it("uses every ghost of a level", () => {
    const met = new Set(DIFFICULTIES_FOR_TEST.flatMap((difficulty) => SEEDS.flatMap((seed) => planRun(difficulty, seed).map((ghost) => ghost.id))));
    expect(GHOSTS.filter((ghost) => !met.has(ghost.id)).map((ghost) => ghost.id)).toEqual([]);
  });

  it("gets harder: well-known names, then a mix, then the forgotten ones", () => {
    const share = (difficulty: Difficulty, level: Difficulty) => SEEDS.flatMap((seed) => planRun(difficulty, seed)).filter((ghost) => ghost.level === level).length / (SEEDS.length * RUN_LENGTH);
    expect(share("easy", "easy")).toBe(1);
    expect(share("medium", "medium")).toBeGreaterThanOrEqual(0.7);
    expect(share("hard", "hard")).toBeGreaterThanOrEqual(0.8);
  });

  it("lets the big and the broken ones take turns: none comes twice in a row", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      let recent: Recent = { seen: [], missed: [] }, before: string[] = [];
      for (const seed of SEEDS.slice(0, 60)) {
        const run = planRun(difficulty, seed, recent), broken = run.filter((ghost) => ghost.today.length > 1).map((ghost) => ghost.id);
        expect(broken.filter((id) => before.includes(id)), `${difficulty} ${seed}`).toEqual([]);
        before = broken;
        recent = updateRecent(recent, run.map((ghost) => ({ key: keyOf(ghost), good: true })));
      }
    }
  });

  it("never holds more countries than the server allows points for", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const seed of SEEDS) {
      const pieces = planRun(difficulty, seed).filter((ghost) => ghost.today.length > 1).reduce((sum, ghost) => sum + ghost.today.length, 0);
      expect(pieces).toBeLessThanOrEqual(difficulty === "hard" ? 21 : 10);
    }
  });

  it("brings ghosts the player has not met, and old mistakes again", () => {
    const first = planRun("easy", "one"), second = planRun("easy", "two", { seen: first.map(keyOf), missed: [keyOf(first[2])] });
    const again = second.filter((ghost) => first.includes(ghost));
    expect(again.map((ghost) => ghost.id)).toContain(first[2].id);
    expect(again.length).toBeLessThanOrEqual(3);
  });
});

describe("a turn", () => {
  const siam = GHOSTS.find((ghost) => ghost.id === "siam")!, yugoslavia = GHOSTS.find((ghost) => ghost.id === "yugoslavia")!;

  it("ends at home with the right country", () => {
    const turn = tapLand(startTurn(siam, false), "THA");
    expect(turn.end).toBe("home");
    expect(isGood(turn)).toBe(true);
    expect(tapLand(turn, "LAO")).toBe(turn);
  });

  it("ends when the lantern is empty; the same wrong country costs only once", () => {
    let turn = startTurn(siam, false);
    for (const code of ["LAO", "LAO", "MMR"]) turn = tapLand(turn, code);
    expect(oilLeft(turn)).toBe(1);
    expect(turn.end).toBeNull();
    turn = tapLand(turn, "KHM");
    expect(turn.end).toBe("lost");
    expect(isGood(turn)).toBe(false);
  });

  it("collects all countries of a broken one, Kosovo is welcome but not needed", () => {
    let turn = startTurn(yugoslavia, false);
    turn = tapLand(turn, "XKX");
    expect(turn.last?.kind).toBe("also");
    expect(turn.wrong).toHaveLength(0);
    for (const code of yugoslavia.today) { expect(turn.end).toBeNull(); expect(missing(turn)).toContain(code); turn = tapLand(turn, code); }
    expect(turn.end).toBe("home");
  });

  it("never ends in the dark while practising", () => {
    let turn = startTurn(siam, true);
    for (const code of ["LAO", "MMR", "KHM", "VNM", "THA"]) turn = tapLand(turn, code);
    expect(turn.end).toBe("home");
    expect(isGood(turn)).toBe(false);
  });
});

describe("points", () => {
  it("stay under their maximum, whatever happens", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const ghost of GHOSTS) {
      const most = maxPoints(ghost.today.length, difficulty), oil = oilFor(ghost);
      for (let wrong = 0; wrong < oil; wrong++) for (const streakBefore of [0, 3, 9]) {
        const points = pointsFor({ ghost, found: ghost.today.length, wrong, home: true, streakBefore, difficulty });
        expect(points).toBeGreaterThan(0);
        expect(points).toBeLessThanOrEqual(most.home);
        expect(Number.isInteger(points)).toBe(true);
      }
      expect(pointsFor({ ghost, found: ghost.today.length - 1, wrong: oil, home: false, streakBefore: 9, difficulty })).toBe(most.lost);
      expect(pointsFor({ ghost, found: ghost.today.length, wrong: 0, home: true, streakBefore: 9, difficulty })).toBe(most.home);
    }
    expect(maxPoints(1, "easy")).toEqual({ home: 150, lost: 0 });
    expect(maxPoints(15, "hard")).toEqual({ home: 450 * DIFFICULTY_MULTIPLIER.hard, lost: 280 * DIFFICULTY_MULTIPLIER.hard });
  });
});
