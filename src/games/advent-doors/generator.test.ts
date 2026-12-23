import { describe, expect, it } from "vitest";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { CUSTOMS } from "./customs";
import { buildDoors, doorPoints } from "./generator";

describe("advent doors", () => {
  it("has a complete, spoiler-free entry for every country", () => {
    expect(CUSTOMS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(CUSTOMS.map((c) => c.cca3)).size).toBe(CUSTOMS.length);
    for (const custom of CUSTOMS) {
      expect(new Set([custom.cca3, ...custom.others]).size, custom.cca3).toBe(4);
      for (const code of [custom.cca3, ...custom.others]) expect(getCountryByCca3(code), code).toBeTruthy();
      for (const locale of ["en", "de"] as const) {
        const name = countryName(getCountryByCca3(custom.cca3)!, locale).toLowerCase();
        for (const text of [custom.clue[locale], custom.hint[locale]]) {
          expect(text.length).toBeGreaterThan(20);
          expect(text.toLowerCase()).not.toContain(name);
        }
        expect(custom.fact[locale].length).toBeGreaterThan(20);
      }
    }
  });
  it("fills every door once and repeats for the same seed", () => {
    const doors = buildDoors("a", 24);
    expect(doors).toHaveLength(24);
    expect(new Set(doors.map((d) => d.custom.cca3)).size).toBe(24);
    for (const door of doors) expect(door.options).toContain(door.custom.cca3);
    expect(buildDoors("a", 24)).toEqual(doors);
    expect(buildDoors("b", 24)).not.toEqual(doors);
  });
  it("scores", () => {
    expect([doorPoints(true, false, 0), doorPoints(true, true, 2), doorPoints(true, false, 9), doorPoints(false, false, 9)]).toEqual([100, 70, 150, 0]);
  });
});
