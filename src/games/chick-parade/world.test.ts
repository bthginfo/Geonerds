import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { poolFor } from "./sim";
import { buildWorld, cellMiddle, EASTER, EASTER_ISLAND, GRID_H, GRID_W, isLand, ownerAt, roomySpots, scaleAt, SEA } from "./world";

const world = buildWorld(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8")));

describe("the iced planet", () => {
  it.each([
    ["Berlin", 52.5, 13.4, "DEU"], ["Nairobi", -1.3, 36.8, "KEN"], ["Brasília", -15.8, -47.9, "BRA"], ["Alice Springs", -23.7, 133.9, "AUS"],
    ["Maseru's mountains", -29.6, 28.3, "LSO"], ["Chukotka beyond the date line", 66.5, -174, "RUS"], ["Kaliningrad", 54.7, 21, "RUS"], ["Anchorage", 61.3, -149.6, "USA"],
  ] as const)("knows that %s lies in the right country", (_, lat, lng, code) => expect(ownerAt(world, lat, lng)).toBe(code));

  it("has water where there is water", () => {
    for (const [lat, lng] of [[0, -30], [40, 180], [-60, 0], [43, 34]]) expect([lat, lng, ownerAt(world, lat, lng), isLand(world, lat, lng)]).toEqual([lat, lng, null, false]);
  });

  it("draws Easter Island as a place of its own, far from any other coast", () => {
    expect(ownerAt(world, EASTER.lat, EASTER.lng)).toBe(EASTER_ISLAND);
    for (let angle = 0; angle < 360; angle += 15) expect(isLand(world, EASTER.lat + 11 * Math.sin(angle), EASTER.lng + 11 * Math.cos(angle))).toBe(false);
  });

  it("never gives two neighbours the same icing", () => {
    const same = new Set<string>();
    for (let row = 0; row < GRID_H - 1; row++) for (let col = 0; col < GRID_W; col++) {
      const a = world.owners[row * GRID_W + col];
      for (const b of [world.owners[(row + 1) * GRID_W + col], world.owners[row * GRID_W + ((col + 1) % GRID_W)]]) if (a !== b && a !== SEA && b !== SEA && world.tints[a] === world.tints[b]) same.add([world.codes[a], world.codes[b]].sort().join("/"));
    }
    expect([...same]).toEqual([]);
  });

  it("keeps every outline in one piece across the date line", () => {
    for (const piece of world.pieces) for (const ring of piece.rings) for (let i = 1; i < ring.length; i++) if (Math.abs(ring[i][0] - ring[i - 1][0]) > 100) throw new Error(`${world.codes[piece.owner]} jumps at ${ring[i]}`);
  });

  it("finds a place for an egg in every country it asks for, inside that country", () => {
    const spots = roomySpots(world);
    for (const code of poolFor(world, "hard")) for (const spot of spots.get(code)!) expect([code, ownerAt(world, spot.lat, spot.lng)]).toEqual([code, code]);
  });

  it("asks for more countries on every level", () => {
    const [easy, medium, hard] = (["easy", "medium", "hard"] as const).map((level) => new Set(poolFor(world, level)));
    expect(easy.size).toBeGreaterThan(35);
    expect(medium.size).toBeGreaterThan(85);
    expect(hard.size).toBeGreaterThan(125);
    for (const code of ["DEU", "FRA", "BRA", "USA", "AUS", "CHN", "EGY"]) expect([code, easy.has(code)]).toEqual([code, true]);
    // Too small to be hit by a bunny.
    for (const code of ["VAT", "MCO", "MLT", "SGP"]) expect([code, hard.has(code)]).toEqual([code, false]);
  });

  it("walks closer where countries are small", () => {
    const [europe, siberia] = [scaleAt(47, 15), scaleAt(62, 100)];
    expect(europe).toBeLessThan(siberia * 0.75);
    for (let cell = 0; cell < GRID_W * GRID_H; cell += 997) { const { lat, lng } = cellMiddle(cell), s = scaleAt(lat, lng); expect(s >= 0.29 && s <= 1).toBe(true); }
  });
});
