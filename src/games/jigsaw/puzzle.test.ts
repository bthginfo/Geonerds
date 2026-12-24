import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import {
  JIGSAW_PRESENTATION,
  compassSector,
  dropMatchesTarget,
  eligibleNeighborPuzzles,
  isRealBoardDrop,
  neighborPuzzleForAnchor,
  neighborRunSummary,
  placementFits,
  selectNeighborPuzzles,
  type NeighborTarget,
} from "./puzzle";
import { indexWorld, middleOf, regionView, widestSpot, type RegionShape } from "./region";
import { parseCountries } from "@/lib/geo";

const IDS = new Set(COUNTRIES.filter((country) => country.ccn3).map((country) => String(country.ccn3)));

describe("Neighbor Jigsaw", () => {
  it("builds India with exactly its six real land neighbors", () => {
    const india = getCountryByCca3("IND")!;
    const puzzle = neighborPuzzleForAnchor(india, IDS);
    expect(puzzle?.neighbors.map((country) => country.cca3)).toEqual(["BGD", "BTN", "MMR", "CHN", "NPL", "PAK"]);
  });

  it("selects deterministic, unique puzzles for a supplied random source", () => {
    const a = selectNeighborPuzzles(COUNTRIES, IDS, "medium", 3, () => 0.42);
    const b = selectNeighborPuzzles(COUNTRIES, IDS, "medium", 3, () => 0.42);
    expect(a.map((puzzle) => puzzle.anchor.cca3)).toEqual(b.map((puzzle) => puzzle.anchor.cca3));
    expect(new Set(a.map((puzzle) => puzzle.anchor.cca3)).size).toBe(a.length);
  });

  it.each(["easy", "medium", "hard"] as const)("returns complete reciprocal %s neighborhoods in the configured range", (difficulty) => {
    const puzzles = eligibleNeighborPuzzles(COUNTRIES, IDS, difficulty);
    const { minNeighbors, maxNeighbors } = JIGSAW_PRESENTATION[difficulty];
    expect(puzzles.length).toBeGreaterThan(0);
    for (const puzzle of puzzles) {
      expect(puzzle.neighbors.length).toBeGreaterThanOrEqual(minNeighbors);
      expect(puzzle.neighbors.length).toBeLessThanOrEqual(maxNeighbors);
      expect(new Set(puzzle.neighbors.map((neighbor) => neighbor.cca3)).size).toBe(puzzle.neighbors.length);
      for (const neighbor of puzzle.neighbors) {
        expect(puzzle.anchor.borders).toContain(neighbor.cca3);
        expect(neighbor.borders).toContain(puzzle.anchor.cca3);
      }
      expect(puzzle.neighbors.map((neighbor) => neighbor.cca3)).toEqual(puzzle.anchor.borders);
    }
  });

  it("rejects the whole puzzle instead of dropping a neighbor without geometry", () => {
    const india = getCountryByCca3("IND")!;
    const withoutBangladesh = new Set(IDS);
    withoutBangladesh.delete(String(getCountryByCca3("BGD")!.ccn3));
    expect(neighborPuzzleForAnchor(india, withoutBangladesh)).toBeNull();
  });

  it("rejects asymmetric border data", () => {
    const india = getCountryByCca3("IND")!;
    const broken = { ...india, borders: [...india.borders, "JPN"] };
    expect(neighborPuzzleForAnchor(broken, IDS)).toBeNull();
  });

  it("accepts rough, expanded and tiny-target drops but rejects the wrong side", () => {
    const target: NeighborTarget = { code: "NPL", cx: 560, cy: 170, bounds: [[530, 155], [590, 185]], tiny: false };
    expect(dropMatchesTarget({ x: 560, y: 170 }, target, "hard")).toBe(true);
    expect(dropMatchesTarget({ x: 620, y: 170 }, target, "medium")).toBe(true);
    expect(dropMatchesTarget({ x: 320, y: 170 }, target, "easy")).toBe(false);

    const tiny: NeighborTarget = { code: "BTN", cx: 580, cy: 215, bounds: [[576, 211], [584, 219]], tiny: true };
    expect(dropMatchesTarget({ x: 645, y: 215 }, tiny, "hard")).toBe(true);
  });

  it("reports broad compass sectors without exposing a target", () => {
    const anchor = { cx: 300, cy: 220 };
    expect(compassSector(anchor, { cx: 300, cy: 80 })).toBe("N");
    expect(compassSector(anchor, { cx: 430, cy: 110 })).toBe("NE");
    expect(compassSector(anchor, { cx: 140, cy: 230 })).toBe("W");
  });

  it("aggregates multi-round totals and country hits without duplicates", () => {
    const first = neighborPuzzleForAnchor(getCountryByCca3("IND")!, IDS)!;
    const second = neighborPuzzleForAnchor(getCountryByCca3("PAK")!, IDS)!;
    const summary = neighborRunSummary([first, second]);
    expect(summary.total).toBe(first.neighbors.length + second.neighbors.length);
    expect(summary.countryHits).toContain("IND");
    expect(summary.countryHits).toContain("PAK");
    expect(new Set(summary.countryHits).size).toBe(summary.countryHits.length);
  });

  it("treats a tray tap as selection and only a real board release as a drop", () => {
    const board = { left: 100, right: 700, top: 50, bottom: 450 };
    expect(isRealBoardDrop({ x: 40, y: 500 }, { x: 42, y: 501 }, board)).toBe(false);
    expect(isRealBoardDrop({ x: 40, y: 500 }, { x: 80, y: 480 }, board)).toBe(false);
    expect(isRealBoardDrop({ x: 40, y: 500 }, { x: 350, y: 250 }, board)).toBe(true);
  });

  it("takes every piece at its place and none in the place of another", () => {
    const world = indexWorld(parseCountries(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8"))));
    const board = { width: 390, height: 390 };
    let swaps = 0, taken = 0;
    for (const difficulty of ["easy", "medium", "hard"] as const) for (const puzzle of eligibleNeighborPuzzles(COUNTRIES, IDS, difficulty).filter((_, index) => index % 3 === 0)) {
      const all = [puzzle.anchor, ...puzzle.neighbors];
      const view = regionView(world, String(puzzle.anchor.ccn3), { ...board, around: puzzle.neighbors.map((country) => String(country.ccn3)), inset: { top: 16, right: 16, bottom: 16, left: 16 } })!;
      const shapes = new Map<string, RegionShape>(all.map((country) => [country.cca3, view.byId.get(String(country.ccn3))!]));
      for (const country of puzzle.neighbors) {
        const shape = shapes.get(country.cca3)!, { at } = widestSpot(shape, board.width, board.height);
        expect(placementFits(at, country.cca3, shapes, board, difficulty), `${puzzle.anchor.cca3}: ${country.cca3} tapped`).toBe(true);
        expect(placementFits(middleOf(shape.box), country.cca3, shapes, board, difficulty), `${puzzle.anchor.cca3}: ${country.cca3} dropped`).toBe(true);
        for (const other of puzzle.neighbors) if (other !== country) {
          const spot = widestSpot(shapes.get(other.cca3)!, board.width, board.height);
          if (spot.room < 32) continue;
          swaps++;
          if (placementFits(spot.at, country.cca3, shapes, board, difficulty)) taken++;
        }
      }
    }
    expect(swaps).toBeGreaterThan(150);
    expect(taken / swaps).toBeLessThan(0.03);
  }, 30_000);
});
