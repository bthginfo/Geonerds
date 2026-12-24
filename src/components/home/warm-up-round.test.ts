import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { COUNTRIES } from "@/data/countries";
import { parseCountries } from "@/lib/geo";
import { createSeededRandom } from "@/lib/random";
import { dealWarmUp, tierFor, viewOf } from "./warm-up-round";

const shapes = new Map(parseCountries(JSON.parse(readFileSync("public/geo/countries-110m.json", "utf8"))).filter((entry) => entry.id).map((entry) => [String(entry.id), entry.geometry]));
const pool = COUNTRIES.filter((country) => shapes.has(String(country.ccn3)));

describe("warm-up on the home page", () => {
  it("offers four different countries, the lit one among them", () => {
    const random = createSeededRandom("warm-up");
    for (let index = 0; index < 400; index++) {
      const round = dealWarmUp(pool, index % 12, [], random);
      expect(new Set(round.options.map((country) => country.cca3)).size).toBe(4);
      expect(round.options).toContain(round.answer);
      expect(round.answer.difficulty).toBeLessThanOrEqual(tierFor(index % 12));
      expect(shapes.has(String(round.answer.ccn3))).toBe(true);
    }
  });
  it("does not repeat a recent country", () => {
    const random = createSeededRandom("recent");
    const recent = pool.filter((country) => country.difficulty === 1).slice(0, 12).map((country) => country.cca3);
    for (let index = 0; index < 200; index++) expect(recent).not.toContain(dealWarmUp(pool, 0, recent, random).answer.cca3);
  });
  it("points the globe at the mainland and never further away than the whole globe", () => {
    const of = (cca3: string) => viewOf(shapes.get(String(COUNTRIES.find((country) => country.cca3 === cca3)!.ccn3))!);
    expect(of("RUS").zoom).toBe(1);
    expect(of("DEU").zoom).toBeGreaterThan(2);
    expect(of("USA").lon).toBeLessThan(-90);
    expect(of("USA").lon).toBeGreaterThan(-110);
    for (const country of pool) {
      const view = of(country.cca3);
      expect(view.zoom).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(view.lon) && Number.isFinite(view.lat)).toBe(true);
    }
  });
});
