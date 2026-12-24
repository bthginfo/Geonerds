import { describe, expect, it } from "vitest";
import { COUNTRIES } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import { generateRankingRounds, rankingKey, rankingValue } from "./generator";

describe("ranking puzzle variety", () => {
  it.each(["easy", "medium", "hard"] as const)("produces 50 unique unsolved %s puzzles with all five metrics", (difficulty) => {
    const rounds = generateRankingRounds(COUNTRIES, difficulty, 50, createSeededRandom("ranking"));
    expect(rounds).toEqual(generateRankingRounds(COUNTRIES, difficulty, 50, createSeededRandom("ranking")));
    expect(rounds).toHaveLength(50);
    expect(new Set(rounds.map((round) => round.metric)).size).toBe(5);
    const signatures = new Set<string>();
    for (const round of rounds) {
      expect(round.items.map((country) => country.cca3)).not.toEqual(round.sorted.map((country) => country.cca3));
      expect(new Set(round.items.map((country) => Math.round(rankingValue(country, round.metric)))).size).toBe(round.items.length);
      const values = round.sorted.map((country) => rankingValue(country, round.metric));
      expect(values).toEqual([...values].sort((a, b) => round.dir === "asc" ? a - b : b - a));
      signatures.add(`${round.metric}:${round.items.map((country) => country.cca3).sort().join(",")}`);
    }
    expect(signatures.size).toBe(50);
  });
  it("handles empty, too-small, invalid and overlarge requests in bounded time", () => {
    expect(generateRankingRounds([], "hard", 50)).toEqual([]);
    expect(generateRankingRounds(COUNTRIES.slice(0, 2), "easy", 10)).toEqual([]);
    expect(generateRankingRounds(COUNTRIES, "easy", NaN)).toEqual([]);
    expect(generateRankingRounds(COUNTRIES, "easy", 10000)).toHaveLength(100);
  });
  it("never starts solved, whichever end is on top", () => {
    for (const round of generateRankingRounds(COUNTRIES, "easy", 60, createSeededRandom("ends"))) {
      const items = round.items.map((country) => country.cca3), sorted = round.sorted.map((country) => country.cca3);
      expect(items).not.toEqual(sorted);
      expect(items).not.toEqual([...sorted].reverse());
    }
  });
  it("brings back a few old mistakes and leaves out what was asked lately", () => {
    const first = generateRankingRounds(COUNTRIES, "medium", 10, createSeededRandom("a"));
    const keys = first.map((round) => rankingKey(round.metric, round.items));
    const recent = { seen: keys, missed: [keys[2], keys[5], keys[7], "area:XXX,DEU", "bogus"] };
    const next = generateRankingRounds(COUNTRIES, "medium", 10, createSeededRandom("a"), recent);
    const repeated = next.map((round) => rankingKey(round.metric, round.items)).filter((key) => keys.includes(key));
    expect(next).toHaveLength(10);
    expect(new Set(next.map((round) => rankingKey(round.metric, round.items))).size).toBe(10);
    expect(repeated).toHaveLength(2);
    expect(repeated.every((key) => recent.missed.includes(key))).toBe(true);
    expect(recent.missed).not.toContain(rankingKey(next[0].metric, next[0].items));
    // Puzzles of another level have another size and stay away.
    const hard = generateRankingRounds(COUNTRIES, "hard", 10, createSeededRandom("a"), recent);
    expect(hard.every((round) => round.items.length === 5)).toBe(true);
  });
});
