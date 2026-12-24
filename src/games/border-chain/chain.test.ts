import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import { HAND, LINKED, dealTiles, decoysFor, neighboursOf, nextStop, refill, specialBorder } from "./chain";

const country = (code: string) => getCountryByCca3(code)!;

describe("border chain tiles", () => {
  it.each(["easy", "medium", "hard"] as const)("deals every neighbour once and only real non-neighbours as decoys (%s)", (difficulty) => {
    for (const entry of LINKED) {
      const random = createSeededRandom(`${difficulty}:${entry.cca3}`);
      const names = new Set(neighboursOf(entry).map((neighbour) => neighbour.cca3));
      const deal = dealTiles(entry, difficulty, random);
      const all = [...deal.tiles, ...deal.queue];
      expect(deal.tiles.length).toBeLessThanOrEqual(HAND);
      expect(new Set(all).size).toBe(all.length);
      expect([...names].every((code) => all.includes(code))).toBe(true);
      const decoys = all.filter((code) => !names.has(code));
      expect(decoys.length).toBeGreaterThanOrEqual(3);
      for (const code of decoys) { expect(entry.borders).not.toContain(code); expect(code).not.toBe(entry.cca3); expect(specialBorder(code, entry.cca3)).toBeUndefined(); }
    }
  });

  it("only knows borders on land that both sides have", () => {
    for (const entry of LINKED) for (const other of neighboursOf(entry)) expect(neighboursOf(other).map((back) => back.cca3), `${entry.cca3}-${other.cca3}`).toContain(entry.cca3);
    expect(specialBorder("BRA", "FRA")?.de).toContain("Guayana");
    expect(specialBorder("FRA", "BRA")).toEqual(specialBorder("BRA", "FRA"));
  });

  it("uses the neighbours' neighbours on hard and keeps them out on easy", () => {
    const second = new Set(neighboursOf(country("DEU")).flatMap((entry) => entry.borders));
    const hard = decoysFor(country("DEU"), "hard", 6, createSeededRandom("a")), easy = decoysFor(country("DEU"), "easy", 6, createSeededRandom("a"));
    expect(hard.every((entry) => second.has(entry.cca3))).toBe(true);
    expect(easy.some((entry) => second.has(entry.cca3))).toBe(false);
  });

  it("always leaves a missing neighbour on the table until all are found", () => {
    for (const code of ["CHN", "RUS", "BRA", "COD", "DEU", "FRA"]) {
      let deal = dealTiles(country(code), "medium", createSeededRandom(code));
      const found = new Set<string>(), names = new Set(neighboursOf(country(code)).map((entry) => entry.cca3));
      const missing = (tile: string) => names.has(tile) && !found.has(tile);
      while (found.size < names.size) {
        const hit = deal.tiles.find(missing);
        expect(hit, `${code}: ${found.size} of ${names.size}`).toBeDefined();
        found.add(hit!);
        deal = refill(deal, hit!, missing);
        expect(new Set(deal.tiles).size).toBe(deal.tiles.length);
      }
    }
  });

  it("goes on across a border that was found and never back", () => {
    const pool = LINKED;
    const next = nextStop({ from: country("DEU"), found: new Set(["POL", "FRA"]), visited: new Set(["FRA"]), pool });
    expect(next.cca3).toBe("POL");
    const jump = nextStop({ from: country("PRT"), found: new Set(["ESP"]), visited: new Set(["ESP"]), pool });
    expect(["PRT", "ESP"]).not.toContain(jump.cca3);
    const fresh = nextStop({ from: country("DEU"), found: new Set(["POL", "FRA", "CZE"]), visited: new Set(), pool, recent: { seen: ["CZE", "FRA"], missed: [] } });
    expect(fresh.cca3).toBe("POL");
  });
});
