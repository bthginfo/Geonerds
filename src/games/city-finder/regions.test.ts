import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import data from "@/data/country-cities.json";
import { cityLngLat, type CityData } from "./logic";
import { clearlyOutside, distanceToRegionKm, parseRegions, pointInPolygon, regionAt, regionBonus, regionName, regionOfCity, REGION_BONUS, type RegionSet } from "./regions";

const CITY_DATA = data as unknown as CityData;
const DIR = resolve(process.cwd(), "public/geo/regions");
const sets = new Map<string, RegionSet>();
function regionsOf(cca3: string): RegionSet {
  let set = sets.get(cca3);
  if (!set) {
    set = parseRegions(JSON.parse(readFileSync(resolve(DIR, `${cca3}.json`), "utf8")));
    sets.set(cca3, set);
  }
  return set;
}

describe("a pin outside the country", () => {
  // One degree is about 111 km here.
  const island = [[[10, 0], [11, 0], [11, 1], [10, 1], [10, 0]]];

  it("is named only when it is clearly outside, so that a harbour town is not", () => {
    expect(clearlyOutside([10.5, 0.5], [island], 8)).toBe(false);
    expect(clearlyOutside([10, -0.05], [island], 8)).toBe(false);
    expect(clearlyOutside([10, -0.5], [island], 8)).toBe(true);
  });

  it("works across the date line", () => {
    const fiji = [[[179, 0], [-179, 0], [-179, 1], [179, 1], [179, 0]]];
    expect(clearlyOutside([-179.02, 1.03], [fiji], 8)).toBe(false);
    expect(clearlyOutside([-170, 0.5], [fiji], 8)).toBe(true);
  });
});

describe("point in polygon", () => {
  const square = [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]];
  const withHole = [square[0], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]];

  it("finds points inside, outside and in holes, whatever the winding", () => {
    expect(pointInPolygon([5, 5], square)).toBe(true);
    expect(pointInPolygon([5, 5], [[...square[0]].reverse()])).toBe(true);
    expect(pointInPolygon([11, 5], square)).toBe(false);
    expect(pointInPolygon([5, 5], withHole)).toBe(false);
    expect(pointInPolygon([2, 2], withHole)).toBe(true);
  });

  it("handles rings across the antimeridian", () => {
    const fiji = [[[179, -17], [-179, -17], [-179, -19], [179, -19], [179, -17]]];
    expect(pointInPolygon([179.9, -18], fiji)).toBe(true);
    expect(pointInPolygon([-179.5, -18], fiji)).toBe(true);
    expect(pointInPolygon([178, -18], fiji)).toBe(false);
  });

  it("falls back to the nearest region only within the tolerance", () => {
    const set: RegionSet = {
      borders: { type: "MultiLineString", coordinates: [] },
      regions: [{ id: "a", n: "A", polygons: [square], box: [0, 0, 10, 10], area: 100, geometry: { type: "MultiPolygon", coordinates: [square] } }],
    };
    expect(regionAt([5, 5], set)?.id).toBe("a");
    expect(regionAt([10.05, 5], set)?.id).toBe("a"); // ~5.5 km off the coast
    expect(regionAt([10.05, 5], set, 0)).toBeNull();
    expect(regionAt([11, 5], set)).toBeNull(); // ~110 km away
    expect(distanceToRegionKm([10.1, 5], set.regions[0])).toBeCloseTo(11.09, 0);
  });
});

describe("region bonus", () => {
  it("adds a quarter of the round's points for the right region", () => {
    expect(REGION_BONUS).toBe(0.25);
    expect(regionBonus(100, true)).toBe(25);
    expect(regionBonus(150, true)).toBe(38);
    expect(regionBonus(200, false)).toBe(0);
    expect(regionBonus(0, true)).toBe(0); // practice or a miss: nothing to add to
  });
});

describe("public/geo/regions", () => {
  const manifest = JSON.parse(readFileSync(resolve(DIR, "manifest.json"), "utf8"));

  it("records its Natural Earth source and has one file per City Finder country", () => {
    expect(manifest.source).toMatch(/Natural Earth.*Admin-1/);
    expect(manifest.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    const files = readdirSync(DIR).filter((name) => /^[A-Z]{3}\.json$/.test(name)).map((name) => name.slice(0, 3)).sort();
    expect(files).toEqual(Object.keys(CITY_DATA.countries).sort());
  });

  it("parses every file into named regions with finite geometry, at a small size", () => {
    const sizes: number[] = [];
    for (const cca3 of Object.keys(CITY_DATA.countries)) {
      sizes.push(statSync(resolve(DIR, `${cca3}.json`)).size);
      const set = regionsOf(cca3);
      expect(set.regions.length, cca3).toBeGreaterThan(0);
      const ids = new Set(set.regions.map((r) => r.id));
      expect(ids.size, `${cca3} unique ids`).toBe(set.regions.length);
      for (const locale of ["en", "de"] as const) {
        const names = set.regions.map((r) => regionName(r, locale));
        expect(new Set(names).size, `${cca3} unique ${locale} region names`).toBe(names.length);
      }
      for (const region of set.regions) {
        expect(region.n.trim().length, `${cca3} ${region.id}`).toBeGreaterThan(0);
        expect(region.box.every(Number.isFinite), `${cca3} ${region.n}`).toBe(true);
        expect(regionName(region, "de").length).toBeGreaterThan(0);
      }
    }
    sizes.sort((a, b) => a - b);
    expect(sizes[sizes.length >> 1]).toBeLessThan(40_000);
    expect(sizes[sizes.length - 1]).toBeLessThan(120_000);
  });

  it("puts each city inside exactly one region of its country, with at most 2 % exceptions", () => {
    let total = 0;
    const outside: string[] = [];
    const overlapping: string[] = [];
    for (const [cca3, cities] of Object.entries(CITY_DATA.countries)) {
      const set = regionsOf(cca3);
      for (const city of cities) {
        total += 1;
        const hits = set.regions.filter((r) => r.polygons.some((polygon) => pointInPolygon(cityLngLat(city), polygon)));
        if (hits.length === 0) outside.push(`${cca3} ${city.n}`);
        if (hits.length > 1) overlapping.push(`${cca3} ${city.n}`);
      }
    }
    expect(overlapping).toEqual([]);
    expect(outside.length / total).toBeLessThanOrEqual(0.02);
    // The build's full-detail match agrees with the drawn outlines for all but a few border towns.
    let crossed = 0;
    let stored = 0;
    for (const [cca3, cities] of Object.entries(CITY_DATA.countries)) {
      const set = regionsOf(cca3);
      for (const city of cities) {
        const id = set.cityRegions?.[city.n];
        if (!id) continue;
        stored += 1;
        expect(set.regions.some((r) => r.id === id), `${cca3} ${city.n} region id`).toBe(true);
        const drawn = set.regions.find((r) => r.polygons.some((polygon) => pointInPolygon(cityLngLat(city), polygon)));
        if (drawn && drawn.id !== id) crossed += 1;
      }
    }
    expect(stored / total).toBeGreaterThanOrEqual(0.98);
    expect((outside.length + crossed) / total).toBeLessThanOrEqual(0.02);
    // The coastal tolerance used in play recovers nearly all of them.
    const unresolved = outside.filter((entry) => {
      const [cca3, ...name] = entry.split(" ");
      const city = CITY_DATA.countries[cca3].find((c) => c.n === name.join(" "))!;
      return regionAt(cityLngLat(city), regionsOf(cca3)) === null;
    });
    expect(unresolved.length / total).toBeLessThanOrEqual(0.005);
  });

  it("knows the regions of well-known cities", () => {
    const find = (cca3: string, name: string) => CITY_DATA.countries[cca3].find((c) => c.n === name)!;
    expect(regionAt(cityLngLat(find("DEU", "Munich")), regionsOf("DEU"))?.n).toBe("Bavaria");
    expect(regionName(regionAt(cityLngLat(find("DEU", "Munich")), regionsOf("DEU"))!, "de")).toBe("Bayern");
    expect(regionAt(cityLngLat(find("USA", "Chicago")), regionsOf("USA"))?.n).toBe("Illinois");
    expect(regionOfCity(find("USA", "New York City"), regionsOf("USA"))?.n).toBe("New York");
    expect(regionOfCity(find("USA", "Washington, D.C."), regionsOf("USA"))?.n).toBe("District of Columbia");
    expect(regionAt(cityLngLat(find("FRA", "Lyon")), regionsOf("FRA"))?.n).toBe("Auvergne-Rhône-Alpes");
    expect(regionAt(cityLngLat(find("ITA", "Milan")), regionsOf("ITA"))?.n).toBe("Lombardy");
    expect(regionAt(cityLngLat(find("CHE", "Geneva")), regionsOf("CHE"))).not.toBeNull();
  });

  it("leaves out far-flung overseas regions and Crimea", () => {
    const names = (cca3: string) => regionsOf(cca3).regions.map((r) => r.n);
    expect(names("USA")).not.toContain("Hawaii");
    expect(names("USA")).not.toContain("Alaska");
    expect(names("FRA")).not.toContain("Guyane française");
    expect(names("PRT")).not.toContain("Azores");
    expect(regionAt([34.1, 44.95], regionsOf("RUS"), 0)).toBeNull();
    expect(regionAt([34.1, 44.95], regionsOf("UKR"), 0)).toBeNull();
    expect(names("USA").length).toBeGreaterThanOrEqual(48);
  });
});
