import { readFileSync } from "node:fs";
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { describe, expect, it } from "vitest";
import cities from "@/data/country-cities.json";
import { getCountryByCca3 } from "@/data/countries";
import { PLACES } from "@/games/pin/places";
import { PEAKS } from "@/games/pin/peaks";
import { distanceKm } from "@/components/globe/math";
import { DAILY_POOLS, dailyPool, generatePins, MAX_TOTAL, pinPoints, scorePin, shareLine } from "./logic";
import { PIN_PLACES } from "./places";

type CityRow = { n: string; la: number; lo: number };

describe("five pins places", () => {
  it("has unique names and known countries", () => {
    expect(new Set(PIN_PLACES.map((p) => p.en)).size).toBe(PIN_PLACES.length);
    for (const p of PIN_PLACES) for (const code of p.cca3) expect(getCountryByCca3(code), `${p.en} ${code}`).toBeTruthy();
  });

  it("matches the coordinates of the source datasets", () => {
    const pins = [...PLACES, ...PEAKS];
    for (const p of PIN_PLACES) {
      if (p.en === "Singapore") continue; // Not in the city dataset; checked against the country below.
      const rows = p.cca3.flatMap((code) => (cities.countries as Record<string, CityRow[]>)[code] ?? []).filter((c) => c.n === p.en).map((c) => ({ lat: c.la, lng: c.lo }));
      const sources = [...rows, ...pins.filter((x) => x.en === p.en || x.en.startsWith(`${p.en} (`))];
      expect(sources.some((s) => distanceKm(s, p) < 1), p.en).toBe(true);
    }
  });

  it("lies in (or right next to) one of its countries", () => {
    const topology = JSON.parse(readFileSync("public/geo/countries-10m.json", "utf8")) as Topology<{ countries: GeometryCollection }>;
    const shapes = feature(topology, topology.objects.countries).features;
    for (const p of PIN_PLACES) {
      if (!p.cca3.length) { expect(p.lat).toBeLessThan(-60); continue; }
      const own = p.cca3.map((code) => shapes.find((f) => Number(f.id) === Number(getCountryByCca3(code)?.ccn3))).filter((f) => f !== undefined);
      // Shores, border peaks and bays may sit just outside the simplified outline.
      const near = [0, 0.15, 0.45].some((r) => Array.from({ length: r ? 8 : 1 }, (_, i) => [p.lng + r * Math.cos((i * Math.PI) / 4), p.lat + r * Math.sin((i * Math.PI) / 4)] as [number, number]).some((pt) => own.some((f) => geoContains(f, pt))));
      expect(near, p.en).toBe(true);
    }
  }, 60_000);
});

describe("five pins boards", () => {
  it("is deterministic and well mixed over 400 seeds", () => {
    for (let i = 0; i < 400; i++) {
      const a = generatePins(`seed-${i}`);
      expect(a).toEqual(generatePins(`seed-${i}`));
      expect(a).toHaveLength(5);
      expect(new Set(a.map((p) => p.continent)).size).toBeGreaterThanOrEqual(4);
      expect(a.map((p) => p.tier).slice(0, 3)).toEqual([1, 1, 2]);
      expect(a[4].tier).toBe(3);
      for (let x = 0; x < 5; x++) for (let y = 0; y < x; y++) expect(distanceKm(a[x], a[y])).toBeGreaterThan(1500);
    }
  });
  it("gives full daily boards without repeats inside four days", () => {
    let previous: string[] = [];
    for (let day = 1; day <= 200; day++) {
      const pins = generatePins(`day-${day}`, dailyPool(day)).map((p) => p.en);
      expect(pins).toHaveLength(5);
      expect(pins.some((name) => previous.includes(name))).toBe(false);
      previous = [...previous, ...pins].slice(-5 * (DAILY_POOLS - 1));
    }
  });
});

describe("five pins scoring", () => {
  it("falls smoothly from 100 to 0", () => {
    expect(pinPoints(0)).toBe(100);
    expect(pinPoints(30)).toBe(100);
    expect(pinPoints(500)).toBe(78);
    expect(pinPoints(2000)).toBe(35);
    expect(pinPoints(20015)).toBe(0);
    for (let km = 0; km < 20000; km += 50) expect(pinPoints(km + 50)).toBeLessThanOrEqual(pinPoints(km));
  });
  it("adds up to 800", () => {
    const total = [0, 1, 2, 3, 4].reduce((sum, i) => sum + scorePin(PIN_PLACES[i], PIN_PLACES[i], i).total, 0);
    expect(total).toBe(MAX_TOTAL);
    expect(MAX_TOTAL).toBe(800);
    expect(shareLine([100, 75, 50, 20, 0], 345)).toBe("🎯🟢🟡🟠🔴 345/800");
  });
});
