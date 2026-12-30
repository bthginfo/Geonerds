import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { angleBetween, clamp, cross, dot, normalize, toLatLng, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";
import { countsAs, feel, FINGER, judge, struck, type Eye } from "./aim";
import { around, breadthOf, buildAtlas, middleOf, ownerAt, reach, spanFrom, wayTo } from "./atlas";
import { isNamed, nameOf } from "./names";
import { rectsAround } from "./paint";
import { POOLS } from "./pool";
import { TEXTS } from "./texts";

const atlas = buildAtlas(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8")));
const ALL = [...POOLS.easy, ...POOLS.medium, ...POOLS.hard], RAD = Math.PI / 180;
const at = (lat: number, lng: number) => { const owner = ownerAt(atlas, { lat, lng }); return owner < 0 ? null : atlas.keys[owner]; };
const middles = new Map(ALL.map((code) => [code, middleOf(atlas, atlas.owners.get(code)!)]));

/** The view of a phone, 844 pixels high, with the whole globe on it. */
function phone(facing: LatLng, distance = 6.27, height = 844): Eye {
  const eye = toVec3(facing.lat, facing.lng, distance), front = normalize([-eye[0], -eye[1], -eye[2]]), right = normalize(cross(front, [0, 1, 0])), up = cross(right, front), size = height / 2 / Math.tan(20 * RAD);
  const from = (p: Vec3): Vec3 => [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  return {
    at: eye,
    project: (p) => { const d = from(p), deep = dot(d, front); return { x: (dot(d, right) / deep) * size, y: (-dot(d, up) / deep) * size }; },
    scale: (p) => (size * RAD) / Math.hypot(...from(p)),
  };
}
/** The place on the ground some pixels away from another one. */
function beside(place: LatLng, eye: Eye, px: number, angle: number): LatLng {
  const p = toVec3(place.lat, place.lng), east = normalize(cross([0, 1, 0], p)), north = cross(p, east), step = (px / eye.scale(p)) * RAD;
  return toLatLng(normalize([0, 1, 2].map((i) => p[i] + (east[i] * Math.cos(angle) + north[i] * Math.sin(angle)) * step) as Vec3));
}

describe("the map", () => {
  it("knows what lies where", () => {
    expect([at(52.5, 13.4), at(-29.6, 28.2), at(43.94, 12.46), at(35.3, 33.4), at(42.6, 21), at(66, -172), at(-17.8, 178), at(-80, 40), at(0, -30), at(9.5, 44)]).toEqual(["DEU", "LSO", "SMR", "CYP", "Kosovo", "RUS", "FJI", "Antarctica", null, "SOM"]);
  });
  it("draws no more lines than the other globe games", () => {
    expect(atlas.borders.reduce((sum, edge) => sum + edge.line.length, 0)).toBeLessThan(5600);
    expect(atlas.coasts.reduce((sum, edge) => sum + edge.line.length, 0)).toBeLessThan(24_000);
    for (const { owners: [a, b] } of atlas.borders) expect(a).not.toBe(b);
  });
  it("finds a place inside every country", () => {
    for (const code of ALL) { const owner = atlas.owners.get(code); expect([code, owner === undefined]).toEqual([code, false]); const middle = middles.get(code)!; if (middle.room > 0) expect([code, at(middle.lat, middle.lng)]).toEqual([code, code]); }
  });
  it("measures to the nearest border", () => {
    const km = (code: string, lat: number, lng: number) => reach(atlas, atlas.owners.get(code)!, { lat, lng }).angle * 6371;
    expect(km("FRA", 46, 2)).toBe(0);
    expect(km("GBR", 48.85, 2.35)).toBeGreaterThan(180);
    expect(km("GBR", 48.85, 2.35)).toBeLessThan(270);
    // Across the date line.
    expect(km("FJI", -17, -179.5)).toBeLessThan(120);
    const near = around(atlas, { lat: 49.6, lng: 6.1 }, 0.02).map(({ owner }) => atlas.keys[owner]);
    expect(near[0]).toBe("LUX");
    expect(near).toEqual(expect.arrayContaining(["FRA", "BEL", "DEU"]));
    expect(spanFrom(atlas, atlas.owners.get("RUS")!, toVec3(60, 40)) / RAD).toBeGreaterThan(50);
  });
  it("tells the way as people say it", () => {
    expect([wayTo({ lat: 40, lng: 0 }, { lat: 60, lng: 0 }), wayTo({ lat: 0, lng: 170 }, { lat: 0, lng: -170 }), wayTo({ lat: 10, lng: 10 }, { lat: -20, lng: -20 }), wayTo({ lat: 50, lng: 10 }, { lat: 49.5, lng: 2 })]).toEqual([0, 2, 5, 6]);
  });
  it("has a name for everything that can be hit", () => {
    for (const locale of ["en", "de"] as Locale[]) {
      for (const key of atlas.keys) {
        expect([key, isNamed(key)]).toEqual([key, true]);
        const name = nameOf(key, locale);
        expect(name.label.length).toBeGreaterThan(2);
        expect(name.label).not.toMatch(/\*|\.$|^(the|der|die|das) /);
        expect(name.opening[0]).toBe(name.opening[0].toUpperCase());
        for (const text of [TEXTS[locale].ask(name), TEXTS[locale].struck(name), TEXTS[locale].here(name)]) expect(text).not.toMatch(/undefined|\*|the the|die die/);
      }
    }
  });
});

describe("hitting", () => {
  it("works in the middle of every country with the whole globe in view", () => {
    for (const code of ALL) {
      const middle = middles.get(code)!, eye = phone({ lat: clamp(middle.lat, -86, 86), lng: middle.lng });
      expect([code, judge(feel(atlas, middle, eye), [code], 0)]).toEqual([code, { slot: 0, good: true, hit: code }]);
    }
  });
  it("forgives a finger beside a small country", () => {
    for (const code of ALL) {
      const middle = middles.get(code)!, eye = phone({ lat: middle.lat * 0.8, lng: middle.lng - 20 }), size = breadthOf(atlas, atlas.owners.get(code)!) * 2 * eye.scale(toVec3(middle.lat, middle.lng));
      if (size > 8) continue;
      for (let i = 0; i < 8; i++) expect([code, i, countsAs(feel(atlas, beside(middle, eye, 6, (i * Math.PI) / 4), eye), code)]).toEqual([code, i, true]);
    }
  });
  it("does not take a large neighbour for the country that was called", () => {
    for (const code of ALL) {
      for (const other of getCountryByCca3(code)!.borders) {
        const owner = atlas.owners.get(other);
        if (owner === undefined || !middles.has(other)) continue;
        const middle = middles.get(other)!, eye = phone(middle);
        if (breadthOf(atlas, owner) * 2 * eye.scale(toVec3(middle.lat, middle.lng)) < 26) continue;
        const tap = feel(atlas, middle, eye);
        expect([code, other, countsAs(tap, code)]).toEqual([code, other, false]);
        expect(struck(tap)).toBe(other);
      }
    }
  });
  it("gives a throw to the bowl whose country was hit", () => {
    const brazil = { lat: -10, lng: -53 }, eye = phone({ lat: -10, lng: -50 }), tap = feel(atlas, brazil, eye);
    expect(judge(tap, ["PER", "BRA", "IND"], 0)).toEqual({ slot: 1, good: true, hit: "BRA" });
    expect(judge(tap, ["PER", null, "IND"], 0)).toEqual({ slot: 0, good: false, hit: "BRA" });
    // Nothing in hand and nothing hit: the throw is not made.
    expect(judge(tap, [null, "PER", "IND"], 0)).toBeNull();
  });
  it("knows the sea", () => {
    const eye = phone({ lat: 0, lng: -30 });
    expect(struck(feel(atlas, { lat: 0, lng: -30 }, eye))).toBeNull();
    expect(judge(feel(atlas, { lat: 0, lng: -30 }, eye), ["BRA"], 0)).toEqual({ slot: 0, good: false, hit: null });
    // A tiny island is caught from a finger's width away, a continent is not.
    expect(struck({ near: [{ key: "MUS", px: FINGER - 1, size: 2 }], inside: null, middle: 0 })).toBe("MUS");
    expect(struck({ near: [{ key: "BRA", px: FINGER - 1, size: 90 }], inside: null, middle: 0 })).toBeNull();
  });
});

describe("the part of the picture a cloud redraws", () => {
  it("covers the whole cloud, across the date line and at the poles", () => {
    for (const [lat, lng] of [[0, 0], [10, 179], [-20, -179.5], [80, 30], [-89, 0], [52, 10], [68, -170]]) {
      const middle = toVec3(lat, lng), radius = 0.3, rects = rectsAround(middle, radius);
      for (const [west, south, east, north] of rects) { expect(west).toBeGreaterThanOrEqual(-1e-9); expect(east).toBeLessThanOrEqual(1 + 1e-9); expect(south).toBeLessThan(north); expect(west).toBeLessThan(east); }
      for (let y = -88; y <= 88; y += 4) {
        for (let x = -180; x < 180; x += 4) {
          if (angleBetween(middle, toVec3(y, x)) > radius) continue;
          const u = (x + 180) / 360, v = (y + 90) / 180;
          expect(rects.some(([west, south, east, north]) => u >= west && u <= east && v >= south && v <= north), `${lat},${lng}: ${y},${x}`).toBe(true);
        }
      }
    }
    // A cloud in the middle latitudes touches only a small part of the picture.
    const [rect] = rectsAround(toVec3(45, 10), 0.35);
    expect((rect[2] - rect[0]) * (rect[3] - rect[1])).toBeLessThan(0.05);
  });
});
