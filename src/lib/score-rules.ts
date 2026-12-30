import type { RunResult } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";

/** Why a result waits for the administrator instead of going on the leaderboard. */
export type HoldReason = "no_ticket" | "too_long" | "overlap" | "score" | "rounds" | "speed";

type Rule = (c: number, miss: number, m: number, run: RunResult) => number;

/**
 * The most points a run can earn, from its correct answers (c), its other
 * questions (miss) and the difficulty multiplier (m). Each limit follows the
 * scoring code of its game: change them together. "Loose" marks open-ended
 * games where the limit is what practice allows, not a proven maximum.
 */
const quiz: Rule = (c, _, m) => 200 * m * c;
const MAX_SCORE: Record<string, Rule> = {
  flags: quiz, capitals: quiz, outline: quiz, origin: quiz, waters: quiz, "map-click": quiz, "flag-pie": quiz, "flag-mosaic": quiz,
  draw: (c, miss, m) => 250 * m * c + 126 * m * miss,
  ranking: (c, miss, m) => 100 * m * c + 60 * m * miss,
  pin: (c, miss, m) => 100 * m * c + 85 * m * miss,
  neighbors: (c, _, m) => 100 * m * c,
  nameall: (c, _, m) => 40 * m * c,
  colorflag: (c, miss, m, run) => (run.mode === "pro" ? 120 * m * c + 96 * m * miss : 100 * m * c),
  "country-radar": (c, _, m) => 250 * m * c,
  adastra: (c, _, m) => 100 * m * c,
  "flag-scratch": (c, _, m) => 1000 * m * c,
  "rare-finds": (c) => 100 * c,
  "five-pins": (_, miss) => [800, 769, 738, 707, 645, 552][Math.min(5, miss)],
  "size-up": (c, miss, m) => 1000 * m * c + 523 * m * miss,
  "city-finder": (c, miss, m) => 200 * m * (c + miss),
  jigsaw: (c) => 180 * c + 10 * c * (c + 1),
  connections: (c) => 180 * c + 10 * c * (c + 1),
  grid: (c) => 246 * c + (c >= 9 ? 650 : 0),
  minesweeper: () => 1725,
  "geo-groups": (c, _, m) => 250 * m * (c + (c >= 4 ? 1 : 0)),
  "letter-atlas": (c) => 1800 * c,
  "place-trails": (c, miss, m) => 150 * m * c + 50 * m * miss + (miss ? 0 : 300 * m),
  "geo-brackets": (_, miss, m) => Math.max(0, 1000 - 200 * miss) * m,
  "higher-lower": (c) => 150 * c,
  millionaire: (c) => 25 * c * c + 225 * c,
  "border-chain": (c, _, m) => 100 * m * c,
  route: (c, _, m) => 60 * m * c,
  "atlas-match": (c) => 1000 * c,
  "sky-courier": (c, _, m, run) => 528 * m * c + 10 * m * (1 + run.durationMs / 6000),
  // Correct: holes at par or better. Correct: borders crossed through the right ring.
  "country-golf": (c, miss, m) => 300 * m * c + 100 * m * miss,
  "balloon-voyage": (c, miss, m) => 250 * m * c + 50 * m * (miss + 1),
  "world-empire": (c, _, m) => 90 * m * c + 560 * m,
  "speed-duel": (c, miss) => 150 * c + 500 * Math.floor((c + miss) / 3),
  "sleigh-drop": (c, _, m) => 150 * m * c,
  "advent-doors": (c) => 150 * c,
  "midnight-chase": (c, _, m) => 150 * m * c,
  "flag-fireworks": (c, _, m) => 200 * m * c,
  // Per egg 100, 50 for speed, 10 for each of eleven chicks, and 25 more when its chick arrives.
  "chick-parade": (c, miss, m) => 285 * m * c + 65 * m * miss,
  "sunset-lanterns": (c, _, m) => 150 * m * c,
  // Per passenger home in time 100, 50 for the streak and 50 when the whole train is early.
  "journey-home": (c, _, m) => 200 * m * c,
  "halfway-hearts": (c, miss, m) => 150 * m * c + 66 * m * miss,
  "powder-planet": (c, miss, m) => 200 * m * c + 20 * m * miss,
  // Missed: one of two pranks on a page found at once.
  "fools-atlas": (c, miss, m) => 150 * m * c + 50 * m * miss,
  "midsummer-sun": (c, miss, m) => 200 * m * c + 79 * m * miss,
  // Missed: lit up with a hint.
  "sea-of-lights": (c, miss, m) => 300 * m * c + 240 * m * miss,
  // On top 20 for every country of the broken ones: two small ones and the big one at the end.
  "ghost-countries": (c, _, m, run) => 150 * m * c + 20 * m * (run.difficulty === "hard" ? 21 : 10),
  "advent-calendar": (c, miss) => 300 * c + 100 * miss,
  // Loose: long combo chains could pay more per piece, but not over a whole run.
  "atlas-blast": (c, miss, m) => m * (600 * (c + miss) + 90 * c),
};

/** Most questions a run can have, where the game fixes it. */
const MAX_TOTAL: Record<string, number> = {
  ranking: 50, "flag-scratch": 5, "rare-finds": 5, "five-pins": 5, "size-up": 6, "city-finder": 40, jigsaw: 72, connections: 6, grid: 9, minesweeper: 4,
  "geo-groups": 4, "letter-atlas": 1, "place-trails": 8, "geo-brackets": 12,
  "sleigh-drop": 12, "advent-doors": 24, "midnight-chase": 12, "flag-fireworks": 12, "chick-parade": 12, "advent-calendar": 24,
  "sunset-lanterns": 12, "journey-home": 18, "halfway-hearts": 8, "powder-planet": 15, "fools-atlas": 10, "midsummer-sun": 10, "sea-of-lights": 6, "ghost-countries": 10,
  "country-golf": 9,
};
/**
 * Average time per right answer below which a run of five or more is no longer
 * believable: about half of the fastest of 2,750 real results (December 2026).
 */
const MIN_ANSWER_MS = 700;
const MIN_MS: Record<string, number> = {
  flags: 900, capitals: 1200, outline: 1000, origin: 1200, "map-click": 1000, colorflag: 1000, nameall: 1000, "flag-mosaic": 1000, "flag-pie": 1500,
  "atlas-match": 1400, "city-finder": 1500, "geo-brackets": 3000, "higher-lower": 1500, "place-trails": 2000, "rare-finds": 3000, "speed-duel": 2000,
  connections: 1500, draw: 3000, grid: 3000, millionaire: 2000, neighbors: 2500, pin: 2500, route: 1300, "sky-courier": 300, waters: 1500,
  "sleigh-drop": 1500, "advent-doors": 1500, "midnight-chase": 900, "flag-fireworks": 1500, "chick-parade": 2000, "advent-calendar": 1500,
  "sunset-lanterns": 1500, "journey-home": 700, "halfway-hearts": 2000, "powder-planet": 1000, "fools-atlas": 1500, "midsummer-sun": 1500, "sea-of-lights": 1500, "ghost-countries": 1500,
  "country-golf": 3000, "balloon-voyage": 1500,
};

/** Null when the result is possible for a person playing this game. Expects a well-formed run. */
export function scoreIssue(run: RunResult): Extract<HoldReason, "score" | "rounds" | "speed"> | null {
  const { gameId, correct, total } = run, miss = total - correct;
  const limit = MAX_SCORE[gameId];
  if (!limit) return "score";
  if (total > (MAX_TOTAL[gameId] ?? Infinity)) return "rounds";
  // One point per question for rounding.
  if (run.score > limit(correct, miss, DIFFICULTY_MULTIPLIER[run.difficulty], run) + total + 1) return "score";
  if (correct >= 5 && run.durationMs < correct * (MIN_MS[gameId] ?? MIN_ANSWER_MS)) return "speed";
  return null;
}
