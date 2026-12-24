import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { countryFitsCell, exampleSolution, generateFallbackGrid, generateGrid, matchesGridConstraint, validateGridEntry, type GridConstraint, type GridConstraintKind } from "./generator";

const clue = (kind: GridConstraintKind, value: string): GridConstraint => ({ id: `${kind}:${value}`, kind, value });
const fits = (code: string, kind: GridConstraintKind, value: string) => matchesGridConstraint(getCountryByCca3(code)!, clue(kind, value));

describe("Geo Grid generator", () => {
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    it(`is deterministic and valid across 100 ${difficulty} seeds`, () => {
      const floor = difficulty === "easy" ? 4 : difficulty === "medium" ? 2 : 1;
      for (let seed = 0; seed < 100; seed++) {
        const first = generateGrid(COUNTRIES, difficulty, seed);
        expect(generateGrid(COUNTRIES, difficulty, seed)).toEqual(first);
        expect(first.cells).toHaveLength(9);
        expect(new Set(first.witness).size).toBe(9);
        for (let index = 0; index < 9; index++) {
          const cell = first.cells[index];
          const witness = COUNTRIES.find((country) => country.cca3 === first.witness[index]);
          expect(cell.candidates.length).toBeGreaterThanOrEqual(floor);
          expect(witness && countryFitsCell(witness, first, cell.row, cell.column)).toBe(true);
        }
      }
    });
  }

  it("rejects reuse even when a country fits another cell", () => {
    const puzzle = generateGrid(COUNTRIES, "easy", 42);
    const code = puzzle.witness[0];
    expect(validateGridEntry(puzzle, COUNTRIES, 0, 0, code, new Set([code]))).toBe("duplicate");
  });

  it("accepts its witness as nine sequential unique entries", () => {
    const puzzle = generateGrid(COUNTRIES, "hard", 91);
    const used = new Set<string>();
    const filled = new Set<number>();
    puzzle.witness.forEach((code, index) => {
      expect(validateGridEntry(puzzle, COUNTRIES, Math.floor(index / 3), index % 3, code, used, filled)).toBe("valid");
      used.add(code); filled.add(index);
    });
  });

  it("keeps every tested fallback board valid", () => {
    for (const difficulty of ["easy", "medium", "hard"] as const) {
      const puzzle = generateFallbackGrid(COUNTRIES, difficulty, 0xffffffff);
      expect(puzzle?.fallback).toBe(true);
      expect(puzzle?.witness).toHaveLength(9);
      expect(new Set(puzzle?.witness).size).toBe(9);
    }
  });

  it("gives hard mode varied compatible boards instead of the same fallback", () => {
    const puzzles = Array.from({ length: 60 }, (_, seed) => generateGrid(COUNTRIES, "hard", seed));
    const signatures = puzzles.map((puzzle) => [...puzzle.rows, ...puzzle.columns].map((clue) => clue.id).join("|"));
    expect(new Set(signatures).size).toBeGreaterThanOrEqual(55);
    expect(puzzles.filter((puzzle) => puzzle.fallback).length).toBeLessThanOrEqual(2);
  });

  it("mixes the clues and never crosses two that exclude or repeat each other", () => {
    for (const difficulty of ["easy", "medium", "hard"] as const) {
      for (let seed = 0; seed < 80; seed++) {
        const { rows, columns, cells } = generateGrid(COUNTRIES, difficulty, seed);
        const kinds = [...rows, ...columns].map((entry) => entry.kind);
        for (const kind of kinds) expect(kinds.filter((entry) => entry === kind).length).toBeLessThanOrEqual(2);
        for (const { row, column, candidates } of cells) {
          if (rows[row].kind === columns[column].kind) expect(["language", "border"]).toContain(rows[row].kind);
          if (difficulty === "easy") expect(candidates.filter((code) => getCountryByCca3(code)!.difficulty <= 2).length).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("accepts every defensible answer", () => {
    expect(fits("TUR", "region", "Europe") && fits("TUR", "region", "Asia")).toBe(true);
    expect(fits("KEN", "hemisphere", "north") && fits("KEN", "hemisphere", "south")).toBe(true);
    expect(fits("BRA", "border", "FRA")).toBe(true);
    // With and without the border to Kosovo.
    expect(fits("ALB", "borders", "medium") && fits("SRB", "borders", "many")).toBe(true);
    expect(fits("ZWE", "currency", "Euro")).toBe(false);
    expect(fits("DEU", "region", "Asia") || fits("DEU", "hemisphere", "south") || fits("DEU", "border", "ITA")).toBe(false);
  });

  it("fills the open cells with different, fitting countries when a run is lost", () => {
    for (let seed = 0; seed < 40; seed++) {
      const puzzle = generateGrid(COUNTRIES, "hard", seed), answers = { 0: puzzle.witness[0], 5: puzzle.witness[5] };
      const examples = exampleSolution(puzzle, COUNTRIES, answers);
      expect(Object.keys(examples)).toHaveLength(7);
      expect(new Set([...Object.values(examples), ...Object.values(answers)]).size).toBe(9);
      for (const [index, code] of Object.entries(examples)) expect(puzzle.cells[Number(index)].candidates).toContain(code);
    }
  });
});
