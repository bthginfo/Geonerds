import { describe, expect, it } from "vitest";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { breakable, clueFact, clueLabel, clueParts } from "./clues";
import { generateGrid, matchesGridConstraint, type GridConstraint } from "./generator";

const clues = new Map<string, GridConstraint>();
for (const difficulty of ["easy", "medium", "hard"] as const) for (let seed = 0; seed < 150; seed++) {
  const { rows, columns } = generateGrid(COUNTRIES, difficulty, seed);
  for (const clue of [...rows, ...columns]) clues.set(clue.id, clue);
}

describe("Geo Grid clues", () => {
  it("keeps every word short enough for a box of 80 pixels", () => {
    expect(clues.size).toBeGreaterThan(60);
    for (const locale of ["de", "en"] as const) for (const clue of clues.values()) {
      const { main, sub } = clueParts(clue, locale);
      for (const piece of main.split(/[\s\u00ad-]/)) expect(piece.length, `${main} (${locale})`).toBeLessThanOrEqual(10);
      for (const piece of (sub ?? "").split(/[\s\u00ad]/)) expect(piece.length, `${sub} (${locale})`).toBeLessThanOrEqual(15);
    }
  });

  it("reads each clue in full, without soft hyphens", () => {
    for (const locale of ["de", "en"] as const) {
      const labels = [...clues.values()].map((clue) => clueLabel(clue, locale));
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels.join()).not.toMatch(/\u00ad|undefined/);
    }
    expect(clueLabel({ id: "", kind: "borders", value: "medium" }, "de")).toBe("3–4 Nachbarländer");
    expect(clueLabel({ id: "", kind: "border", value: "DEU" }, "de")).toBe("grenzt an Deutschland");
    expect(clueLabel({ id: "", kind: "area", value: "medium" }, "de")).toBe("100.000 bis 500.000 km²");
  });

  it("breaks long country names at a syllable", () => {
    for (const locale of ["de", "en"] as const) for (const country of COUNTRIES.filter((entry) => entry.independent)) {
      const name = countryName(country, locale), shown = breakable(name);
      expect(shown.replaceAll("\u00ad", "")).toBe(name);
      for (const piece of shown.split(/[\s\u00ad-]/)) expect(piece.length, `${name} (${locale})`).toBeLessThanOrEqual(10);
    }
  });

  it("names what is true instead", () => {
    const germany = getCountryByCca3("DEU")!;
    expect(clueFact(germany, { id: "", kind: "borders", value: "few" }, "de")).toBe("9 Nachbarländer");
    expect(clueFact(germany, { id: "", kind: "region", value: "Asia" }, "de")).toBe("in Europa");
    for (const clue of clues.values()) for (const country of COUNTRIES.filter((entry) => !matchesGridConstraint(entry, clue)).slice(0, 12)) expect(clueFact(country, clue, "de")).not.toMatch(/undefined|NaN/);
  });
});
