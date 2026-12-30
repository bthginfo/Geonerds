import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import type { Difficulty } from "@/lib/types";
import { PAGES } from "./pages";
import { DOUBLES, ROUNDS, VARIETY, goTogether, kindOf, makeRun } from "./run";

const seeds = Array.from({ length: 150 }, (_, i) => `seed-${i}`);
const LISTS: Record<Difficulty, readonly ("easy" | "medium" | "hard")[]> = { easy: ["easy"], medium: ["easy", "medium"], hard: ["medium", "hard"] };

describe("runs of Fool's Atlas", () => {
  it.each(DIFFICULTIES_FOR_TEST)("are varied and never repeat themselves (%s)", { timeout: 30_000 }, (difficulty) => {
    for (const seed of seeds) {
      const run = makeRun(seed, difficulty), kinds = run.map((round) => round.texts.map(kindOf));
      expect(run).toHaveLength(ROUNDS);
      expect(new Set(run.map((round) => round.page.id)).size, seed).toBe(ROUNDS);
      expect(new Set(run.map((round) => round.key)).size).toBe(ROUNDS);
      expect(new Set(kinds.flat()).size, `${seed}: ${kinds.join(" ")}`).toBeGreaterThanOrEqual(VARIETY);
      for (let i = 1; i < kinds.length; i++) expect(kinds[i].some((kind) => kinds[i - 1].includes(kind)), `${seed}: ${kinds.join(" ")}`).toBe(false);
      expect(["flipped", "missing", "size", "moved", "names"]).toContain(kinds[0][0]);
      for (const { page, texts, pranks } of run) {
        expect(pranks).toHaveLength(texts.length);
        for (const text of texts) expect(LISTS[difficulty].some((level) => page[level].includes(text)), `${difficulty} ${page.id} ${text}`).toBe(true);
      }
    }
  });

  it("hide a second prank on three pages of the hard level only", { timeout: 30_000 }, () => {
    for (const seed of seeds) {
      for (const difficulty of ["easy", "medium"] as const) expect(makeRun(seed, difficulty).every((round) => round.pranks.length === 1)).toBe(true);
      const doubles = makeRun(seed, "hard").map((round) => round.pranks.length > 1);
      expect(doubles.filter(Boolean).length, seed).toBe(DOUBLES);
      expect(doubles.slice(0, 2)).toEqual([false, false]);
      expect(doubles.some((double, i) => double && doubles[i + 1])).toBe(false);
    }
    expect(goTogether("names:FRA-ESP", "names:AUT-CHE")).toBe(false);
    expect(goTogether("names:FRA-ESP", "capitals:ESP-PRT")).toBe(false);
    expect(goTogether("city:milan", "size:ITA*1.4")).toBe(false);
    expect(goTogether("city:milan", "size:CHE*1.9")).toBe(true);
    expect(goTogether("capitals:ESP-PRT", "flags:FRA-ITA")).toBe(false);
  });

  it("are the same for both players of a duel", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      expect(makeRun("duel", difficulty)).toEqual(makeRun("duel", difficulty));
      expect(makeRun("duel", difficulty).map((round) => round.key)).not.toEqual(makeRun("other", difficulty).map((round) => round.key));
    }
  });

  it("bring nothing twice until a player has seen the rest", { timeout: 30_000 }, () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      let seen: string[] = [];
      for (let i = 0; i < 6; i++) {
        const run = makeRun(`again-${i}`, difficulty, seen), texts = run.map((round) => `${round.page.id}/${round.texts[0]}`), before = new Set(seen.flatMap((key) => key.split("/")[1].split("+").map((text) => `${key.split("/")[0]}/${text}`)));
        expect(texts.filter((text) => before.has(text)), `${difficulty} run ${i}`).toEqual([]);
        seen = [...seen, ...run.map((round) => round.key)];
      }
    }
  });

  it("give every page of the atlas and every kind of prank its turn", { timeout: 30_000 }, () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) {
      const all = seeds.slice(0, 120).flatMap((seed) => makeRun(seed, difficulty)), share = (count: number) => count / all.length;
      for (const id of Object.keys(PAGES)) expect(share(all.filter((round) => round.page.id === id).length), `${difficulty} ${id}`).toBeGreaterThan(0.025);
      for (const kind of ["names", "flipped", "size", "missing", "twin", "moved", "island", "capital", "flags", "seas", "line", "compass", "title"]) {
        const count = all.filter((round) => round.texts.some((text) => kindOf(text) === kind)).length;
        // Copies, strays and wrong headings are striking; the hard level does with few or none of them.
        if (difficulty !== "hard" || !["twin", "moved", "title"].includes(kind)) expect(share(count), `${difficulty} ${kind}`).toBeGreaterThan(0.025);
      }
    }
  });
});
