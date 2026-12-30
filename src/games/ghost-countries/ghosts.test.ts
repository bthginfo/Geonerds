import { geoContains } from "d3-geo";
import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { distanceToCountryKm } from "@/lib/geo";
import type { Locale } from "@/lib/types";
import { GHOSTS, keyOf, periodOf } from "./ghosts";
import { KOSOVO } from "./plane";
import { REGIONS } from "./regions";
import { shapesFor } from "./shapes";
import { WORLD } from "./test-world";

describe("ghosts", () => {
  it("are many, about a third of them easy, each with its own name", () => {
    expect(GHOSTS.length).toBeGreaterThanOrEqual(40);
    const easy = GHOSTS.filter((ghost) => ghost.level === "easy").length / GHOSTS.length;
    expect(easy).toBeGreaterThan(0.25);
    expect(easy).toBeLessThan(0.45);
    expect(new Set(GHOSTS.map((ghost) => ghost.id)).size).toBe(GHOSTS.length);
    for (const locale of ["en", "de"] as Locale[]) expect(new Set(GHOSTS.map((ghost) => ghost[locale].name)).size).toBe(GHOSTS.length);
  });

  it("have complete and well-set words in both languages", () => {
    for (const ghost of GHOSTS) for (const locale of ["en", "de"] as Locale[]) {
      const words = ghost[locale], where = `${ghost.id} ${locale}`;
      expect(words.name, where).toBeTruthy();
      if (words.as) expect(words.as, where).not.toBe(words.name);
      expect(words.years, where).not.toMatch(/(?<! [vn]\. Chr)[.?!]$/);
      expect(periodOf(words), where).toMatch(/[^.]\.$/);
      expect(`${periodOf(words)} ${words.story}`, where).not.toContain("..");
      if (words.ask) expect(words.ask, where).toMatch(/\?$/);
      expect(words.story, where).toMatch(/[.”“]$/);
      expect(words.story.length, where).toBeLessThanOrEqual(130);
      const all = Object.values(words).join(" ");
      expect(all, where).not.toMatch(/ [–—-] |["']|·|→/);
      if (locale === "de") expect(all, where).not.toMatch(/[”]|\b(ae|oe|ue)\b/);
      else expect(all, where).not.toMatch(/„/);
    }
  });

  it("name real countries and give a key the result map can read", () => {
    for (const ghost of GHOSTS) {
      expect(ghost.today.length, ghost.id).toBeGreaterThan(0);
      for (const code of ghost.today) expect(getCountryByCca3(code), `${ghost.id} ${code}`).toBeDefined();
      for (const code of ghost.also ?? []) expect(code === KOSOVO || Boolean(getCountryByCca3(code)), code).toBe(true);
      expect(keyOf(ghost).match(/\b[A-Z]{3}\b/g)).toEqual([...ghost.today]);
      expect(ghost.today.filter((code) => ghost.also?.includes(code))).toEqual([]);
    }
  });

  it("have their capitals and places in the right country", () => {
    for (const { id, today, spot } of GHOSTS) {
      if (!spot) continue;
      const feature = WORLD.byId.get(String(getCountryByCca3(today[0])!.ccn3))!;
      const at: [number, number] = [spot.at[0], spot.at[1]];
      expect(geoContains(feature.geometry, at) || distanceToCountryKm(feature.geometry, at) < 12, `${id} ${spot.en}`).toBe(true);
    }
  });

  it("wear outlines that hold all their countries", () => {
    for (const ghost of GHOSTS) {
      const shapes = shapesFor(ghost, WORLD, REGIONS[ghost.region]);
      expect(shapes.length, ghost.id).toBe(ghost.sheet ? 0 : ghost.parts?.length ?? 1);
      for (const shape of shapes) {
        expect(shape.rings[0].length).toBe(260);
        expect(Math.max(shape.width, shape.height), ghost.id).toBeCloseTo(1, 1);
        expect(shape.faces.every((face) => face.room > 0.005), ghost.id).toBe(true);
        if (!ghost.parts) for (const code of ghost.today) expect(shape.pieces.get(code)?.length, `${ghost.id} ${code}`).toBeGreaterThan(0);
      }
    }
  });
});
