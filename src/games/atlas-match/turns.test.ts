import { describe, expect, it } from "vitest";
import { poolForDifficulty } from "@/data/countries";
import { boardSizes, buildAtlasMatchBoards } from "./generator";
import { bestGrid, closeOpen, labelSize, newBoardState, peek, turnCard, type BoardState } from "./turns";

const [board] = buildAtlasMatchBoards(poolForDifficulty("medium"), "medium", 6, "turns");
const [a, b, c] = board.countries;
const flag = (country: { cca3: string }) => `${country.cca3}:flag`, label = (country: { cca3: string }) => `${country.cca3}:label`;
function play(ids: string[], from: BoardState = newBoardState()) {
  let state = from, last: ReturnType<typeof turnCard>[1] = { kind: "ignored" };
  for (const id of ids) [state, last] = turnCard(board, state, id);
  return { state, last };
}

describe("a turn", () => {
  it("collects a pair and counts one move", () => {
    const { state, last } = play([flag(a), label(a)]);
    expect(last).toEqual({ kind: "match", country: a });
    expect(state).toMatchObject({ solved: [a.cca3], open: [], moves: 1, slips: {} });
    expect(turnCard(board, state, flag(a))[1].kind).toBe("ignored");
  });

  it("lets the player explore unknown cards for free", () => {
    const { state, last } = play([flag(a), label(b)]);
    expect(last).toEqual({ kind: "miss", slip: undefined, known: undefined });
    expect(state).toMatchObject({ open: [flag(a), label(b)], moves: 1, slips: {} });
    expect(state.seen.size).toBe(0);
  });

  it("counts a slip when the matching card had been shown before", () => {
    const { state, last } = play([flag(a), label(b), flag(b), label(c)]);
    expect(last).toEqual({ kind: "miss", slip: b, known: "partner" });
    expect(state.slips).toEqual({ [b.cca3]: 1 });
  });

  it("counts a slip when a known card cannot fit", () => {
    const { last } = play([flag(a), flag(b), label(c), flag(a)]);
    expect(last).toEqual({ kind: "miss", slip: c, known: "second" });
  });

  it("turns a missed pair back with the next tap, and opens that card if it was closed", () => {
    const missed = play([flag(a), label(b)]).state;
    const [closed, closing] = turnCard(board, missed, flag(a));
    expect(closing.kind).toBe("closed");
    expect(closed).toMatchObject({ open: [], moves: 1 });
    expect([...closed.seen].sort()).toEqual([flag(a), label(b)].sort());
    const [next, opening] = turnCard(board, missed, flag(c));
    expect(opening.kind).toBe("opened");
    expect(next.open).toEqual([flag(c)]);
    expect(closeOpen(closed)).toBe(closed);
  });

  it("makes every card a known one after a peek", () => {
    const { last } = play([flag(a), label(b)], peek(board, newBoardState()));
    expect(last).toEqual({ kind: "miss", slip: a, known: "partner" });
  });
});

describe("boards", () => {
  it("grow and leave no scraps", () => {
    expect(boardSizes(10, 4)).toEqual([3, 3, 4]);
    expect(boardSizes(10, 6)).toEqual([4, 6]);
    expect(boardSizes(10, 10)).toEqual([10]);
    expect(boardSizes(25, 10)).toEqual([5, 10, 10]);
    expect(boardSizes(7, 10)).toEqual([3, 4]);
    expect(boardSizes(1, 4)).toEqual([1]);
    expect(boardSizes(0, 4)).toEqual([]);
    for (const size of [4, 6, 10]) for (let pairs = 3; pairs < 200; pairs++) {
      const sizes = boardSizes(pairs, size);
      expect(sizes.reduce((sum, value) => sum + value, 0)).toBe(pairs);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(size);
      if (pairs > 7) { expect(Math.min(...sizes), `${pairs}/${size}`).toBeGreaterThanOrEqual(3); expect(sizes.filter((value) => value === 7).length, `${pairs}/${size}`).toBe(0); }
    }
  });

  it("practise the missed countries among a few others, and prefer unseen ones otherwise", () => {
    const pool = poolForDifficulty("medium");
    const practice = buildAtlasMatchBoards(pool, "medium", 10, "practice", undefined, new Set(["PER", "ITA"])).flatMap((entry) => entry.countries.map((country) => country.cca3));
    expect(practice).toHaveLength(4);
    expect(practice).toEqual(expect.arrayContaining(["PER", "ITA"]));
    const seen = pool.slice(0, pool.length - 15).map((country) => country.cca3);
    const fresh = buildAtlasMatchBoards(pool, "easy", 10, "fresh", { seen, missed: [] }).flatMap((entry) => entry.countries);
    expect(fresh.every((country) => !seen.includes(country.cca3))).toBe(true);
  });

  it("fit the screen: portrait on a phone, wide on a desktop, never with holes when it can be helped", () => {
    expect(bestGrid(20, 358, 410, 8).columns).toBe(4);
    expect(bestGrid(12, 358, 410, 8).columns).toBe(3);
    expect(bestGrid(8, 358, 410, 8).columns).toBe(2);
    expect(bestGrid(20, 620, 520, 12).columns).toBe(5);
    expect(bestGrid(12, 620, 520, 12).columns).toBe(4);
    for (const [width, height] of [[358, 410], [328, 330], [620, 520], [420, 230]]) for (let cards = 2; cards <= 20; cards += 2) {
      const grid = bestGrid(cards, width, height, 8), rows = Math.ceil(cards / grid.columns);
      expect(grid.columns * grid.width + (grid.columns - 1) * 8).toBeLessThanOrEqual(width);
      expect(rows * grid.height + (rows - 1) * 8).toBeLessThanOrEqual(height);
      expect(grid.width / grid.height).toBeGreaterThan(0.6);
      expect(grid.width / grid.height).toBeLessThan(1.5);
    }
  });

  it("set short names large and never break a word that fits", () => {
    expect(labelSize("Rom", 70, 60)).toBeGreaterThan(28);
    expect(labelSize("Bandar Seri Begawan", 70, 60)).toBeGreaterThan(13);
    expect(labelSize("Zentralafrikanische Republik", 70, 60)).toBe(11);
  });
});
