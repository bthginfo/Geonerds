import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { feature } from "topojson-client";
import { getCountryByCca3 } from "@/data/countries";
import data from "@/data/country-cities.json";
import { cityLngLat, type CityData } from "./logic";
import { fitCountryProjection, frameWidthKm, playRegionPoints } from "./projection";
import { buildMapPaths } from "./map-paths";

const CITY_DATA = data as unknown as CityData;
const topo = JSON.parse(readFileSync(resolve(process.cwd(), "public/geo/countries-10m.json"), "utf8"));
const features = (feature(topo, topo.objects.countries) as unknown as { features: { id?: string; geometry: GeoJSON.Geometry }[] }).features;

function geometryOf(cca3: string): GeoJSON.Geometry {
  const ccn3 = String(getCountryByCca3(cca3)?.ccn3 ?? "").padStart(3, "0");
  const parts = features.filter((f) => f.id != null && String(f.id) === ccn3);
  expect(parts.length, `${cca3} has map geometry`).toBeGreaterThan(0);
  const polygons = parts.flatMap((f) =>
    f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : []);
  return { type: "MultiPolygon", coordinates: polygons };
}

/** FJI has too few places to be offered, but its antimeridian geometry must still fit. */
const FIJI_PLACES: [number, number][] = [[178.442, -18.133], [179.383, -16.417], [177.467, -17.616], [177.417, -17.8]];

describe("city-finder projection fit", () => {
  const cases = ["DEU", "USA", "RUS", "FRA", "NZL", "FJI", "NOR", "CHL", "IDN", "CHE", "PRT", "ESP"];
  for (const [width, height] of [[390, 480], [760, 480], [288, 360]] as const) {
    for (const cca3 of cases) {
      it(`${cca3} fills a ${width}×${height} map`, () => {
        const places = CITY_DATA.countries[cca3]?.map(cityLngLat) ?? FIJI_PLACES;
        const points = playRegionPoints(geometryOf(cca3), places);
        const frame = fitCountryProjection(points, width, height);
        const [[x0, y0], [x1, y1]] = frame.box;
        for (const value of [x0, y0, x1, y1, ...frame.center]) expect(Number.isFinite(value)).toBe(true);
        // The region lies inside the canvas …
        expect(x0).toBeGreaterThanOrEqual(-0.5);
        expect(y0).toBeGreaterThanOrEqual(-0.5);
        expect(x1).toBeLessThanOrEqual(width + 0.5);
        expect(y1).toBeLessThanOrEqual(height + 0.5);
        // … and fills it along one axis (not a speck in an ocean).
        expect(Math.max((x1 - x0) / width, (y1 - y0) / height)).toBeGreaterThan(0.8);
        expect(Math.min(x1 - x0, y1 - y0)).toBeGreaterThan(20);
        // Every listed place projects inside the frame.
        for (const place of places) {
          const p = frame.projection(place);
          expect(p, `${cca3} ${place}`).not.toBeNull();
          expect(p![0]).toBeGreaterThan(0);
          expect(p![0]).toBeLessThan(width);
          expect(p![1]).toBeGreaterThan(0);
          expect(p![1]).toBeLessThan(height);
        }
        // Inverse round trip at the centre of the canvas.
        const middle = frame.projection.invert?.([width / 2, height / 2]);
        expect(middle && middle.every(Number.isFinite)).toBe(true);
        const back = frame.projection(middle!);
        expect(Math.abs(back![0] - width / 2)).toBeLessThan(0.01);
        expect(frameWidthKm(frame, width, height)).toBeGreaterThan(10);
      });
    }
  }

  it("centres antimeridian countries on their own side of the globe", () => {
    const rus = fitCountryProjection(playRegionPoints(geometryOf("RUS"), CITY_DATA.countries.RUS.map(cityLngLat)), 760, 480);
    expect(rus.center[0]).toBeGreaterThan(80);
    expect(rus.center[0]).toBeLessThan(130);
    expect(rus.kind).toBe("conic");
    const fji = fitCountryProjection(playRegionPoints(geometryOf("FJI"), FIJI_PLACES), 390, 480);
    expect(Math.abs(fji.center[0])).toBeGreaterThan(170);
    const nzl = fitCountryProjection(playRegionPoints(geometryOf("NZL"), CITY_DATA.countries.NZL.map(cityLngLat)), 390, 480);
    expect(nzl.center[0]).toBeGreaterThan(165);
    expect(nzl.center[0]).toBeLessThan(180);
  });

  it("keeps France's frame on the home landmass, not its overseas departments", () => {
    const fra = fitCountryProjection(playRegionPoints(geometryOf("FRA"), CITY_DATA.countries.FRA.map(cityLngLat)), 390, 480);
    expect(fra.center[0]).toBeGreaterThan(-5);
    expect(fra.center[0]).toBeLessThan(10);
    expect(fra.center[1]).toBeGreaterThan(41);
    expect(frameWidthKm(fra, 390, 480)).toBeLessThan(2500);
  });

  it("uses Mercator for countries on the equator", () => {
    const frame = fitCountryProjection(playRegionPoints(geometryOf("IDN"), CITY_DATA.countries.IDN.map(cityLngLat)), 390, 480);
    expect(frame.kind).toBe("mercator");
  });

  it("keeps the country above the row of buttons at the lower edge", () => {
    for (const cca3 of ["AUT", "CHL", "DEU", "RUS"]) {
      const frame = fitCountryProjection(playRegionPoints(geometryOf(cca3), CITY_DATA.countries[cca3].map(cityLngLat)), 390, 530, 0.05, { bottom: 72 });
      expect(frame.box[1][1], cca3).toBeLessThanOrEqual(530 - 72 + 0.5);
    }
  });

  it("draws land beyond the canvas when the view may leave it", () => {
    const all = features as unknown as Parameters<typeof buildMapPaths>[0];
    const points = playRegionPoints(geometryOf("DEU"), CITY_DATA.countries.DEU.map(cityLngLat));
    const bleed = { x: 60, top: 40, bottom: 50 };
    const tight = buildMapPaths(all, "276", fitCountryProjection(points, 390, 530), 390, 530);
    const wide = buildMapPaths(all, "276", fitCountryProjection(points, 390, 530, 0.06, {}, bleed), 390, 530, bleed);
    // The country itself lies inside the canvas and must not move.
    expect(wide.country).toBe(tight.country);
    expect(wide.neighbors.length).toBeGreaterThanOrEqual(tight.neighbors.length);
    expect(wide.neighbors.join("")).toMatch(/M-62,|L-62,/);
    expect(wide.neighborIds).toContain("616"); // Poland
    expect(wide.neighborIds).toHaveLength(wide.neighbors.length);
  });

  it("draws the country and its neighbours as finite paths", () => {
    const all = features as unknown as Parameters<typeof buildMapPaths>[0];
    for (const cca3 of ["DEU", "IND", "RUS", "USA", "CHE"]) {
      const ccn3 = String(getCountryByCca3(cca3)!.ccn3).padStart(3, "0");
      const frame = fitCountryProjection(playRegionPoints(geometryOf(cca3), CITY_DATA.countries[cca3].map(cityLngLat)), 390, 480);
      const paths = buildMapPaths(all, ccn3, frame, 390, 480);
      expect(paths.country.length, cca3).toBeGreaterThan(100);
      expect(paths.neighbors.length, cca3).toBeGreaterThan(0);
      for (const d of [paths.country, ...paths.neighbors]) expect(d).not.toMatch(/NaN|Infinity/);
      // Reversed-winding islets (Maldives) must not flood the map with one canvas-sized shape.
      expect(paths.neighbors.some((d) => /M-2,-2L392,-2L392,482L-2,482Z/.test(d)), cca3).toBe(false);
    }
  });
});
