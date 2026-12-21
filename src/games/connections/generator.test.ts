import { describe, expect, it } from "vitest";
import { COUNTRIES } from "@/data/countries";
import { buildConnectionPuzzle, evidenceLabel, isClearMismatch, matchesRelation } from "./generator";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

describe("Geo Connections generator", () => {
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    it(`builds a fully solvable ${difficulty} chain with one visible answer`, () => {
      const puzzle = buildConnectionPuzzle(COUNTRIES, difficulty, seeded(42));
      expect(puzzle).not.toBeNull();
      for (const step of puzzle!.steps) {
        expect(step.candidates.filter((candidate) => matchesRelation(step.anchor, candidate, step.relation))).toHaveLength(1);
        expect(step.candidates.some((candidate) => candidate.cca3 === step.answer.cca3)).toBe(true);
      }
    });
  }

  it("names shared languages and currencies in German", () => {
    const users = new Map<string, number>();
    for (const country of COUNTRIES) for (const currency of country.currencies) users.set(currency, (users.get(currency) ?? 0) + 1);
    for (const [currency, count] of users) if (count > 1 && currency !== "Euro") expect(evidenceLabel("currency", currency, "de")).not.toBe(currency);
    expect(evidenceLabel("language", "French", "de")).toBe("Französisch");
    expect(evidenceLabel("language", "French", "en")).toBe("French");
  });

  it("treats national variants as the same official language", () => {
    const country = (code: string) => COUNTRIES.find((entry) => entry.cca3 === code)!;
    expect(matchesRelation(country("DEU"), country("AUT"), "language")).toBe(true);
    expect(matchesRelation(country("ROU"), country("MDA"), "language")).toBe(true);
    for (let seed = 1; seed <= 40; seed++) for (const step of buildConnectionPuzzle(COUNTRIES, "hard", seeded(seed))!.steps) {
      for (const candidate of step.candidates) if (candidate !== step.answer) expect(isClearMismatch(step.anchor, candidate, step.relation)).toBe(true);
    }
  });
});
