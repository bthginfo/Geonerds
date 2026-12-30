import { describe, expect, it } from "vitest";
import * as atlas from "@/games/fools-atlas/score";
import { ROUNDS as PAGES } from "@/games/fools-atlas/run";
import * as ghosts from "@/games/ghost-countries/points";
import { planRun } from "@/games/ghost-countries/run";
import { ROUNDS_PER_RUN } from "@/games/halfway-hearts/logic";
import * as hearts from "@/games/halfway-hearts/scoring";
import { PASSENGERS } from "@/games/journey-home/generator";
import * as journey from "@/games/journey-home/score";
import * as sun from "@/games/midsummer-sun/score";
import { roundCount } from "@/games/midsummer-sun/rounds";
import { RUN } from "@/games/powder-planet/plan";
import * as powder from "@/games/powder-planet/rules";
import { ROUNDS as MAPS } from "@/games/sea-of-lights/generator";
import * as lights from "@/games/sea-of-lights/play";
import * as lanterns from "@/games/sunset-lanterns/points";
import { RUN_LENGTH } from "@/games/sunset-lanterns/run";
import { DIFFICULTY_MULTIPLIER } from "./scoring";
import { scoreIssue } from "./score-rules";
import type { Difficulty, GameId } from "./types";

const each = (count: number, points: (index: number) => number) => ({ total: count, score: Array.from({ length: count }, (_, i) => points(i)).reduce((sum, n) => sum + n, 0) });

/** The best run every festive game allows, by its own scoring code. */
const BEST: Partial<Record<GameId, (level: Difficulty) => { total: number; score: number }>> = {
  "sunset-lanterns": (level) => each(RUN_LENGTH, (i) => lanterns.pointsFor(level, i)),
  "journey-home": (level) => {
    const count = PASSENGERS.reduce((sum, n) => sum + n, 0), bonus = PASSENGERS.reduce((sum, n) => sum + journey.journeyBonus(level, n, { used: 10, best: 10, budget: 14 }), 0);
    const run = each(count, (i) => journey.passengerPoints(level, i));
    return { ...run, score: run.score + bonus };
  },
  "halfway-hearts": (level) => each(ROUNDS_PER_RUN, (i) => hearts.roundPoints(hearts.judge(0, 500), level, i)),
  "powder-planet": (level) => each(RUN, (i) => Math.round((powder.HIT + powder.viewBonus(i)) * DIFFICULTY_MULTIPLIER[level])),
  "fools-atlas": (level) => each(PAGES, (i) => atlas.pointsFor([0], 1, i, level)),
  "midsummer-sun": (level) => each(roundCount(level), (i) => sun.guessPoints(level, 0, i)),
  "sea-of-lights": (level) => each(MAPS, () => lights.pointsFor(4, 4, 0, level)),
  "ghost-countries": (level) => {
    const runs = Array.from({ length: 40 }, (_, seed) => planRun(level, `best-${seed}`)).map((run) => each(run.length, (i) => ghosts.pointsFor({ ghost: run[i], found: run[i].today.length, wrong: 0, home: true, streakBefore: i, difficulty: level })));
    return runs.reduce((best, run) => (run.score > best.score ? run : best));
  },
};

describe("score rules of the festive games", () => {
  it.each(Object.entries(BEST).flatMap(([id, best]) => (["easy", "medium", "hard"] as const).map((level) => [id as GameId, level, best(level)] as const)))("%s on %s: the best run counts, a better one waits", (gameId, difficulty, { total, score }) => {
    const run = { gameId, difficulty, mode: "choice" as const, correct: total, total, bestStreak: total, durationMs: total * 6_000, createdAt: 0 };
    expect(score).toBeGreaterThan(0);
    expect(scoreIssue({ ...run, score })).toBeNull();
    expect(scoreIssue({ ...run, score: Math.round(score * 1.4) })).toBe("score");
    expect(scoreIssue({ ...run, score, correct: total + 1, total: total + 9 })).toBe("rounds");
    expect(scoreIssue({ ...run, score, durationMs: total * 500 })).toBe("speed");
  });
});
