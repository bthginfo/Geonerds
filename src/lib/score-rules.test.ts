import { describe, expect, it } from "vitest";
import { GAMES } from "@/games/registry";
import { scoreIssue } from "./score-rules";
import type { RunResult } from "./types";

const run = (change: Partial<RunResult>): RunResult => ({ gameId: "flags", difficulty: "hard", mode: "choice", score: 0, correct: 0, total: 10, bestStreak: 0, durationMs: 60_000, createdAt: 0, ...change });

describe("score rules", () => {
  it("knows every active game", () => {
    // A run worth nothing with one question must be possible everywhere.
    for (const game of GAMES) expect([game.id, scoreIssue(run({ gameId: game.id, total: 1 }))]).toEqual([game.id, null]);
    expect(scoreIssue(run({ gameId: "unknown" as never }))).toBe("score");
  });
  it.each([
    // Real record runs.
    { score: 71_640, correct: 196, total: 196, durationMs: 416_000 },
    { gameId: "map-click", mode: "map", score: 70_972, correct: 196, total: 196, durationMs: 574_000 },
    { gameId: "flag-mosaic", score: 74_620, correct: 187, total: 196, durationMs: 865_000 },
    { gameId: "jigsaw", score: 47_400, correct: 60, total: 60, durationMs: 144_000 },
    { gameId: "border-chain", mode: "timed", score: 7_800, correct: 39, total: 39, durationMs: 60_000 },
    { gameId: "atlas-blast", difficulty: "medium", score: 5_220, correct: 0, total: 37, durationMs: 226_000 },
    // Points without a single right answer are fine where near misses count.
    { gameId: "pin", mode: "pin", score: 500, correct: 0, total: 10 },
    { gameId: "five-pins", difficulty: "medium", score: 552, correct: 0, total: 5 },
  ] as Partial<RunResult>[])("accepts honest run %j", (change) => expect(scoreIssue(run(change))).toBeNull());
  it.each([
    [{ score: 9_999_999, correct: 10 }, "score"],
    [{ score: 1, correct: 0, total: 1_000, gameId: "five-pins" }, "rounds"],
    [{ gameId: "five-pins", difficulty: "medium", score: 900, correct: 5, total: 5 }, "score"],
    [{ gameId: "speed-duel", difficulty: "medium", score: 8_000, correct: 15, total: 15 }, "score"],
    [{ score: 39_000, correct: 100, total: 100, durationMs: 30_000 }, "speed"],
  ] as [Partial<RunResult>, string][])("holds %j", (change, reason) => expect(scoreIssue(run(change))).toBe(reason));
});
