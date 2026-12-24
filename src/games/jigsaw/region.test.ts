import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { parseCountries } from "@/lib/geo";
import { coverBox, distanceTo, indexWorld, insideRings, middleOf, placeLabels, regionView, sizeOf, spread, widestSpot, type Spot } from "./region";

const world = indexWorld(parseCountries(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8"))));
const ccn3 = (code: string) => String(getCountryByCca3(code)!.ccn3);
const neighboursOf = (code: string) => getCountryByCca3(code)!.borders.flatMap((border) => { const country = getCountryByCca3(border); return country?.ccn3 ? [String(country.ccn3)] : []; });

describe("region maps", () => {
  it("shows every country with all of its neighbours inside the window", () => {
    for (const country of COUNTRIES.filter((entry) => entry.independent && entry.borders.length > 0)) {
      const around = neighboursOf(country.cca3);
      const view = regionView(world, String(country.ccn3), { width: 390, height: 300, around, inset: { top: 12, right: 12, bottom: 12, left: 12 } })!;
      expect(view, country.cca3).not.toBeNull();
      for (const id of [String(country.ccn3), ...around]) {
        const shape = view.byId.get(id);
        expect(shape, `${country.cca3}: ${id}`).toBeDefined();
        const [[x0, y0], [x1, y1]] = shape!.box;
        expect(x1 > 2 && y1 > 2 && x0 < 388 && y0 < 298, `${country.cca3}: ${id} is off the window`).toBe(true);
      }
    }
  }, 30_000);

  it("puts marks inside the visible part of a country", () => {
    for (const code of ["AGO", "NOR", "HRV", "CHL", "VNM", "GMB", "FRA"]) {
      const view = regionView(world, ccn3(code), { width: 640, height: 480, around: neighboursOf(code) })!;
      for (const id of [ccn3(code), ...neighboursOf(code)]) {
        const shape = view.byId.get(id)!;
        const { at, room } = widestSpot(shape, 640, 480);
        if (room > 1) expect(insideRings(shape.rings, at), `${code}: ${id}`).toBe(true);
        expect(at[0]).toBeGreaterThanOrEqual(0); expect(at[0]).toBeLessThanOrEqual(640);
        expect(at[1]).toBeGreaterThanOrEqual(0); expect(at[1]).toBeLessThanOrEqual(480);
      }
    }
  });

  it("keeps north up and distances true", () => {
    const view = regionView(world, ccn3("DEU"), { width: 600, height: 600, around: neighboursOf("DEU") })!;
    const berlin = view.project([13.4, 52.52])!, munich = view.project([11.58, 48.14])!;
    expect(munich[1]).toBeGreaterThan(berlin[1]);
    expect(Math.hypot(berlin[0] - munich[0], berlin[1] - munich[1]) * view.kmPerPx).toBeCloseTo(504, -1);
  });

  it("measures distances to a shape, with holes", () => {
    const square: Spot[] = [[0, 0], [100, 0], [100, 100], [0, 100]], hole: Spot[] = [[40, 40], [60, 40], [60, 60], [40, 60]];
    expect(insideRings([square, hole], [20, 20])).toBe(true);
    expect(insideRings([square, hole], [50, 50])).toBe(false);
    expect(distanceTo([square], [50, 50])).toBe(0);
    expect(distanceTo([square], [130, 50])).toBeCloseTo(30);
    expect(distanceTo([square, hole], [50, 50])).toBeCloseTo(10);
  });

  it("moves marks apart without leaving the window", () => {
    const spots = spread([[50, 50], [52, 50], [51, 53], [390, 10]], { gap: 40, width: 390, height: 300, margin: 20 });
    for (let i = 0; i < spots.length; i++) {
      expect(spots[i][0]).toBeGreaterThanOrEqual(20); expect(spots[i][0]).toBeLessThanOrEqual(370);
      for (let j = i + 1; j < spots.length; j++) expect(Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1])).toBeGreaterThan(38);
    }
  });

  it("keeps name labels apart and inside", () => {
    const labels = [["Kroatien", 100, 100], ["Slowenien", 104, 98], ["Bosnien und Herzegowina", 110, 108], ["Ungarn", 300, 6], ["Italien", 4, 292]].map(([text, x, y]) => ({ at: [x, y] as Spot, width: String(text).length * 7 + 16, height: 22 }));
    const spots = placeLabels(labels, 320, 300);
    spots.forEach(([x, y], i) => {
      expect(x - labels[i].width / 2).toBeGreaterThanOrEqual(0); expect(x + labels[i].width / 2).toBeLessThanOrEqual(320);
      expect(y - 11).toBeGreaterThanOrEqual(0); expect(y + 11).toBeLessThanOrEqual(300);
      spots.slice(i + 1).forEach(([ox, oy], k) => {
        const other = labels[i + 1 + k];
        expect(Math.abs(x - ox) >= (labels[i].width + other.width) / 2 - 1 || Math.abs(y - oy) >= 21).toBe(true);
      });
    });
  });

  it("covers a box with a flag that is stretched a little rather than cut in half", () => {
    const tall = coverBox([[0, 0], [100, 300]], 1.5);
    expect(tall.height).toBeGreaterThanOrEqual(300);
    expect(tall.width).toBeCloseTo(450 / 1.7);
    expect(middleOf([[tall.x, tall.y], [tall.x + tall.width, tall.y + tall.height]])).toEqual([50, 150]);
    expect(sizeOf([[0, 0], [30, 10]])).toBe(30);
  });
});
