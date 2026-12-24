import { describe, expect, it } from "vitest";
import { createSeededRandom } from "@/lib/random";
import { pickFresh, updateRecent } from "./recent";

const pool = Array.from({ length: 30 }, (_, index) => `Q${index}`);
const own = (item: string) => item;

describe("questions come back at the right time", () => {
  it("equals a plain sample without a history, so seeded runs keep their stream", () => {
    const plain = pickFresh(pool, own, 10, createSeededRandom("a"));
    expect(pickFresh(pool, own, 10, createSeededRandom("a"), { seen: [], missed: [] })).toEqual(plain);
    expect(new Set(plain).size).toBe(10);
  });

  it("asks unseen questions first and repeats at most a fifth of mistakes", () => {
    const seen = pool.slice(0, 15), missed = pool.slice(0, 8);
    const picks = pickFresh(pool, own, 10, createSeededRandom("b"), { seen, missed });
    expect(new Set(picks).size).toBe(10);
    expect(picks.filter((key) => missed.includes(key))).toHaveLength(2);
    expect(picks.filter((key) => seen.includes(key) && !missed.includes(key))).toHaveLength(0);
  });

  it("falls back to the ones seen longest ago", () => {
    const picks = pickFresh(pool, own, 20, createSeededRandom("c"), { seen: pool.slice(0, 25), missed: [] });
    expect(picks).toHaveLength(20);
    expect([...picks].sort()).toEqual([...pool.slice(25), ...pool.slice(0, 15)].sort());
  });

  it("never returns more than the pool", () => {
    expect(pickFresh(pool.slice(0, 4), own, 10, Math.random, { seen: ["Q1"], missed: ["Q2"] })).toHaveLength(4);
  });

  it("forgets a mistake once it is answered correctly and keeps its lists short", () => {
    const first = updateRecent({ seen: [], missed: [] }, [{ key: "FRA", good: false }, { key: "DEU", good: true }]);
    expect(first).toEqual({ seen: ["FRA", "DEU"], missed: ["FRA"] });
    expect(updateRecent(first, [{ key: "FRA", good: true }])).toEqual({ seen: ["DEU", "FRA"], missed: [] });
    const many = updateRecent(first, Array.from({ length: 200 }, (_, index) => ({ key: `K${index}`, good: false })));
    expect(many.seen).toHaveLength(80);
    expect(many.missed).toHaveLength(40);
  });
});
