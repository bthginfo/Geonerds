import type { Position } from "geojson";
import { readFileSync } from "node:fs";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import { distanceKm } from "@/components/globe/math";
import { getCountryByCca3, getCountryByCcn3 } from "@/data/countries";
import { CITIES } from "./cities";
import { COUPLES } from "./couples";
import { EQUATOR, equatorAt } from "./equator";
import { citiesOf, coupleKey, hasArabCity, wayOfCouple } from "./logic";

const world = JSON.parse(readFileSync("public/geo/countries-10m.json", "utf8")) as Topology<{ countries: GeometryCollection }>;
/** Outlines that cross the date line go on beyond 180 degrees instead of jumping to the other side of the map. */
const unroll = (ring: Position[]) => {
  let shift = 0;
  return ring.map(([lng, lat], i) => {
    if (i) shift -= 360 * Math.round((lng - ring[i - 1][0]) / 360);
    return [lng + shift, lat];
  });
};
const inRing = (ring: Position[], lat: number, lng: number) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[j];
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
};
const lands = feature(world, world.objects.countries).features.flatMap(({ id, properties, geometry }) => {
  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") return [];
  const code = getCountryByCcn3(String(id))?.cca3 ?? (properties as { name: string }).name;
  return (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates).map((rings) => {
    const outline = unroll(rings[0]), lats = outline.map((p) => p[1]), lngs = outline.map((p) => p[0]);
    return { code, outline, holes: rings.slice(1).map(unroll), south: Math.min(...lats), north: Math.max(...lats), west: Math.min(...lngs), east: Math.max(...lngs) };
  });
});
const landAt = (lat: number, lng: number) => lands.find(({ outline, holes, south, north, west, east }) => lat >= south && lat <= north
  && [lng - 360, lng, lng + 360].some((x) => x >= west && x <= east && inRing(outline, lat, x) && !holes.some((hole) => inRing(hole, lat, x))))?.code;
/** Cities on a coast or a border may lie a few kilometres beside the drawn outline. */
const isIn = (cca3: string, lat: number, lng: number) => landAt(lat, lng) === cca3
  || [0.06, 0.12].some((r) => Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).some((turn) => landAt(lat + r * Math.sin(turn), lng + (r * Math.cos(turn)) / Math.cos((lat * Math.PI) / 180)) === cca3));

describe("cities", () => {
  it("lie in their countries, have two names and are all used", () => {
    const used = new Set(COUPLES.flatMap((couple) => [couple.a, couple.b]));
    for (const [id, city] of Object.entries(CITIES)) {
      expect(getCountryByCca3(city.cca3), id).toBeDefined();
      expect(isIn(city.cca3, city.lat, city.lng), id).toBe(true);
      expect(city.en && city.de, id).toBeTruthy();
      expect(used.has(id as keyof typeof CITIES), id).toBe(true);
    }
  });
});

describe("couples", () => {
  it("are many, different and from everywhere", () => {
    expect(COUPLES.length).toBeGreaterThanOrEqual(90);
    expect(new Set(COUPLES.map((couple) => [couple.a, couple.b].sort().join("+"))).size).toBe(COUPLES.length);
    const regions = new Set(COUPLES.flatMap((couple) => citiesOf(couple).map((city) => getCountryByCca3(city.cca3)!.region)));
    expect([...regions].sort()).toEqual(["Africa", "Americas", "Asia", "Europe", "Oceania"]);
    expect(COUPLES.filter(hasArabCity).length).toBeGreaterThanOrEqual(24);
    for (const couple of COUPLES) if (couple.since) expect(couple.since).toBeGreaterThan(1900);
  });

  it("meet in the country, or over the sea, that their words speak of", () => {
    for (const couple of COUPLES) {
      const { middle } = wayOfCouple(couple), land = landAt(middle.lat, middle.lng);
      expect(land === "Greenland" ? "GRL" : land, coupleKey(couple)).toBe(couple.land);
      expect(/\b(over|on the equator)\b/.test(couple.meet.en), coupleKey(couple)).toBe(!couple.land && couple.meet.en !== "in the middle of the Atlantic" && couple.meet.en !== "in the middle of the North Pacific");
      if (couple.near) expect(distanceKm(middle, couple.near), coupleKey(couple)).toBeLessThan(330);
    }
  });

  it("speak both languages properly", () => {
    for (const couple of COUPLES) for (const locale of ["en", "de"] as const) {
      for (const text of [couple.meet[locale], couple.fact[locale], couple.near?.[locale] ?? "x"]) {
        expect(text.trim(), coupleKey(couple)).toBe(text);
        expect(text, coupleKey(couple)).not.toMatch(/ [-–—] |["']|·|\.\.\./);
      }
      expect(couple.fact[locale], coupleKey(couple)).toMatch(/[.“”]$/);
      expect(couple.fact[locale].length, coupleKey(couple)).toBeLessThanOrEqual(118);
      expect(couple.meet[locale], coupleKey(couple)).not.toMatch(/\.$/);
    }
  });
});

describe("the equator", () => {
  it("names the land and the sea along the whole circle", () => {
    expect(EQUATOR.map((stretch) => stretch.to)).toEqual([...EQUATOR.map((stretch) => stretch.to)].sort((a, b) => a - b));
    expect(EQUATOR.at(-1)!.to).toBe(180);
    for (let lng = -179.75; lng < 180; lng += 0.5) {
      const edge = EQUATOR.some((stretch) => Math.abs(stretch.to - lng) < 0.3), { land, en } = equatorAt(lng);
      if (!edge && !en.includes("Amazon")) expect(landAt(0, lng), `${lng}`).toBe(land);
    }
  });
});
