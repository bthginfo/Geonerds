import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCountryByCca3, poolForDifficulty } from "@/data/countries";
import { indexWorld } from "@/games/jigsaw/region";
import { parseCountries } from "@/lib/geo";
import type { Point } from "@/lib/draw-score";
import { seededRandom } from "@/games/grid/generator";
import { drawable, needsDetail, sheetView } from "./sheet-view";
import { addStroke, BLANK, overlapOf, resample, SHEET, type Sketch } from "./sketch";

const world = indexWorld(parseCountries(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8"))));
const codes = (list: { cca3: string }[]) => list.map((country) => country.cca3);

describe("drawing paper", () => {
  it("leaves out countries that are scattered over islands or too small to know", () => {
    const pool = codes(drawable(world));
    for (const code of ["JPN", "IDN", "PHL", "NZL", "MYS", "VAT", "MCO", "NRU", "TUV"]) expect(pool, code).not.toContain(code);
    for (const code of ["DEU", "FRA", "ITA", "USA", "GBR", "NOR", "CHL", "CAN", "LUX", "ISL", "MDG", "AUS"]) expect(pool, code).toContain(code);
    expect(drawable(world, poolForDifficulty("easy")).length).toBeGreaterThanOrEqual(40);
    expect(drawable(world, poolForDifficulty("medium")).length).toBeGreaterThanOrEqual(110);
    // The easy pool never waits for the large file.
    expect(drawable(world, poolForDifficulty("easy")).filter((country) => needsDetail(world, country))).toEqual([]);
  });

  it("puts every country whole on the sheet, with flags inside and apart", () => {
    for (const code of ["DEU", "CHL", "RUS", "USA", "FRA", "ITA", "NOR", "AUS", "ZAF", "LUX", "CHN"]) {
      const sheet = sheetView(world, getCountryByCca3(code)!, "easy")!;
      for (const [x, y] of sheet.box) { expect(x, code).toBeGreaterThanOrEqual(50); expect(x, code).toBeLessThanOrEqual(SHEET - 50); expect(y, code).toBeGreaterThanOrEqual(50); expect(y, code).toBeLessThanOrEqual(SHEET - 50); }
      expect(Math.max(sheet.box[1][0] - sheet.box[0][0], sheet.box[1][1] - sheet.box[0][1]), code).toBeGreaterThan(SHEET - 112);
      sheet.neighbours.forEach(({ at }, i) => {
        expect(Math.min(at[0], at[1], SHEET - at[0], SHEET - at[1]), code).toBeGreaterThanOrEqual(16);
        for (const other of sheet.neighbours.slice(0, i)) expect(Math.hypot(at[0] - other.at[0], at[1] - other.at[1]), code).toBeGreaterThan(28);
      });
    }
    const germany = sheetView(world, getCountryByCca3("DEU")!, "easy")!;
    expect(germany.neighbours.length).toBeGreaterThanOrEqual(7);
    expect(germany.northSouthKm).toBeGreaterThan(800);
    expect(germany.northSouthKm).toBeLessThan(900);
    expect(sheetView(world, getCountryByCca3("CHE")!, "easy")!.mainlandOnly).toBe(false);
    expect(sheetView(world, getCountryByCca3("USA")!, "easy")!.mainlandOnly).toBe(true);
  }, 30_000);

  it("puts a drawing together from strokes in any order, for compact and for narrow countries", () => {
    const random = seededRandom(5);
    for (const code of ["VNM", "CHL", "NOR", "GMB", "ITA", "HRV", "DEU", "BRA", "EGY", "TGO", "SOM"]) {
      const { ring } = sheetView(world, getCountryByCca3(code)!, "hard")!;
      const line = resample([...ring, ring[0]], 5).map(([x, y]): Point => [x + (random() - 0.5) * 3, y + (random() - 0.5) * 3]);
      for (const count of [1, 2, 3, 4, 5]) for (let round = 0; round < 6; round++) {
        const start = Math.floor(random() * line.length), turned = [...line.slice(start), ...line.slice(0, start)];
        const cuts = Array.from({ length: count + 1 }, (_, i) => Math.floor((i * turned.length) / count));
        const strokes = cuts.slice(1).map((to, i) => [...turned.slice(cuts[i], to), turned[to % turned.length]]);
        const order = strokes.map((stroke) => ({ stroke: random() < 0.5 ? [...stroke].reverse() : stroke, at: random() })).sort((a, b) => a.at - b.at);
        const sketch = order.reduce<Sketch>((done, { stroke }) => addStroke(done, stroke), BLANK);
        expect(overlapOf(ring, sketch.points), `${code} in ${count} strokes, round ${round}`).toBeGreaterThan(overlapOf(ring, line) - 0.12);
      }
    }
  }, 30_000);
});
