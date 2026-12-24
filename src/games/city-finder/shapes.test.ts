import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import data from "@/data/country-cities.json";
import { haversineKm } from "@/lib/utils";
import type { CityData } from "./logic";
import {
  FRAME_LADDER_KM, drawFrameKm, drawableCities, drawingValid, ringsKm, shapeIoU, shapePoints, shapeShare, withMidpoints,
  type CityShape, type Px,
} from "./shapes";

const CITY_DATA = data as unknown as CityData;
const DIR = resolve(process.cwd(), "public/geo/city-shapes");
const manifest = JSON.parse(readFileSync(resolve(DIR, "manifest.json"), "utf8")) as {
  source: string; sourceSha256: string; minAreaKm2: number; countries: Record<string, { cities: string[]; bytes: number }>;
};
const load = (cca3: string) => (JSON.parse(readFileSync(resolve(DIR, `${cca3}.json`), "utf8")) as { cities: Record<string, CityShape> }).cities;

const square = (x: number, y: number, side: number): Px[] => [[x, y], [x + side, y], [x + side, y + side], [x, y + side]];

describe("shape scoring", () => {
  it("measures positional overlap (IoU)", () => {
    expect(shapeIoU([square(0, 0, 10)], square(0, 0, 10))).toBeCloseTo(1, 2);
    expect(shapeIoU([square(0, 0, 10)], square(20, 20, 10))).toBe(0);
    expect(shapeIoU([square(0, 0, 10)], square(5, 0, 10))).toBeCloseTo(1 / 3, 1);
    // Any part of a multi-part city counts.
    expect(shapeIoU([square(0, 0, 10), square(20, 0, 10)], square(20, 0, 10))).toBeCloseTo(0.5, 1);
    expect(shapeIoU([square(0, 0, 10)], [[0, 0], [1, 1]])).toBe(0);
  });

  it("gives nothing below 10 % overlap and full points from 70 %, times the difficulty", () => {
    expect(shapeShare(0.05)).toBe(0);
    expect(shapeShare(0.4)).toBeCloseTo(0.5, 6);
    expect(shapeShare(0.8)).toBe(1);
    expect(shapePoints(0.7, "easy")).toBe(100);
    expect(shapePoints(0.7, "medium")).toBe(150);
    expect(shapePoints(0.4, "hard")).toBe(100);
    expect(shapePoints(0.9, "hard", true)).toBe(0);
    expect(shapePoints(Number.NaN, "easy")).toBe(0);
  });

  it("only accepts drawings that enclose an area", () => {
    expect(drawingValid(square(0, 0, 40).concat(square(0, 0, 40)))).toBe(true);
    expect(drawingValid([[0, 0], [50, 0], [50, 2], [0, 2], [0, 1], [1, 1]])).toBe(false);
    expect(drawingValid([[0, 0], [40, 40]])).toBe(false);
  });

  it("takes three corners set with the keyboard as a shape", () => {
    const corners: Px[] = [[0, 0], [60, 0], [30, 50]];
    expect(drawingValid(corners)).toBe(false);
    expect(drawingValid(withMidpoints(corners))).toBe(true);
    expect(withMidpoints(corners.slice(0, 2))).toHaveLength(2);
    expect(withMidpoints(square(0, 0, 40).concat(square(0, 0, 40)))).toHaveLength(8);
  });

  it("draws two or three round distance rings inside every frame", () => {
    expect(FRAME_LADDER_KM.map((km) => [km, ...ringsKm(km)])).toEqual([
      [24, 5, 10], [40, 10, 20], [64, 10, 20, 30], [100, 20, 40], [160, 25, 50, 75], [240, 50, 100],
    ]);
  });

  it("frames the city with a fixed ladder size that holds the whole shape", () => {
    const shape = load("DEU").Berlin;
    const centre: [number, number] = [CITY_DATA.countries.DEU[0].lo, CITY_DATA.countries.DEU[0].la];
    const km = drawFrameKm(shape, centre);
    expect(FRAME_LADDER_KM).toContain(km);
    for (const ring of shape.r) for (const [lng, lat] of ring) {
      expect(Math.abs(lng - centre[0]) * 111.32 * Math.cos((centre[1] * Math.PI) / 180)).toBeLessThan(km / 2);
      expect(Math.abs(lat - centre[1]) * 110.57).toBeLessThan(km / 2);
    }
  });

  it("limits the draw mode to cities with a shape, in their usual order", () => {
    const index = Object.fromEntries(Object.entries(manifest.countries).map(([code, entry]) => [code, entry.cities]));
    const playable = drawableCities(CITY_DATA.countries, index);
    expect(playable.DEU.map((c) => c.n)).toEqual(CITY_DATA.countries.DEU.filter((c) => index.DEU.includes(c.n)).map((c) => c.n));
    expect(playable.DEU.length).toBeGreaterThanOrEqual(10);
    expect(playable.USA.length).toBeGreaterThanOrEqual(10);
  });
});

describe("public/geo/city-shapes", () => {
  it("records its Natural Earth source and lists only existing cities", () => {
    expect(manifest.source).toMatch(/Natural Earth.*Urban Areas/);
    expect(manifest.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    const files = readdirSync(DIR).filter((name) => /^[A-Z]{3}\.json$/.test(name)).map((name) => name.slice(0, 3)).sort();
    expect(files).toEqual(Object.keys(manifest.countries).sort());
    for (const [code, entry] of Object.entries(manifest.countries)) {
      const names = new Set(CITY_DATA.countries[code].map((c) => c.n));
      for (const name of entry.cities) expect(names.has(name), `${code} ${name}`).toBe(true);
      expect(Object.keys(load(code)).sort()).toEqual([...entry.cities].sort());
      expect(entry.bytes).toBeLessThan(100_000);
    }
  });

  it("has closed, finite, substantial outlines next to each city", () => {
    let total = 0;
    for (const code of Object.keys(manifest.countries)) {
      const shapes = load(code);
      for (const city of CITY_DATA.countries[code]) {
        const shape = shapes[city.n];
        if (!shape) continue;
        total += 1;
        expect(shape.a, `${code} ${city.n}`).toBeGreaterThanOrEqual(manifest.minAreaKm2);
        expect(shape.r.length).toBeGreaterThan(0);
        expect(shape.r[0].length, `${code} ${city.n} vertices`).toBeGreaterThanOrEqual(8);
        for (const ring of shape.r) {
          expect(ring[0]).toEqual(ring[ring.length - 1]);
          for (const p of ring) expect(p.every(Number.isFinite)).toBe(true);
        }
        // The city point lies inside the shape or within a few km of it.
        const nearest = Math.min(...shape.r.flat().map(([lng, lat]) => haversineKm([lng, lat], [city.lo, city.la])));
        const radius = Math.sqrt(shape.a);
        expect(nearest, `${code} ${city.n}`).toBeLessThan(radius * 2 + 5);
      }
    }
    expect(total).toBeGreaterThan(1000);
  });

  it("matches the well-known cities and leaves out tiny places", () => {
    const deu = load("DEU");
    for (const name of ["Berlin", "Munich", "Hamburg", "Cologne", "Frankfurt am Main"]) expect(deu[name], name).toBeDefined();
    expect(deu.Berlin.a).toBeGreaterThan(400);
    const usa = load("USA");
    for (const name of ["New York City", "Chicago", "Los Angeles"]) expect(usa[name], name).toBeDefined();
    expect(usa["New York City"].a).toBeGreaterThan(usa.Chicago.a / 2);
  });
});
