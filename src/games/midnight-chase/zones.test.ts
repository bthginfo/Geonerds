import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { buildChase, CHASE_ROUNDS, newYearIn, offsetAt, ZONE_CITIES } from "./zones";

describe("midnight chase", () => {
  it("knows the real offsets on New Year's Eve", () => {
    const at = new Date(Date.UTC(2026, 11, 31, 12));
    for (const [zone, hours] of [["Pacific/Kiritimati", 14], ["Pacific/Auckland", 13], ["Australia/Adelaide", 10.5], ["Asia/Kathmandu", 5.75], ["Europe/Berlin", 1], ["Europe/London", 0], ["America/St_Johns", -3.5], ["America/New_York", -5]] as const) expect(offsetAt(zone, at) / 60, zone).toBe(hours);
    expect(new Date(newYearIn("Europe/Berlin", 2027)).toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });
  it("lists every city once, in a known country", () => {
    expect(new Set(ZONE_CITIES.map((c) => c.en)).size).toBe(ZONE_CITIES.length);
    for (const city of ZONE_CITIES) expect(getCountryByCca3(city.cca3), city.en).toBeTruthy();
  });
  it("always has exactly one city at midnight, in chronological order", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (let seed = 0; seed < 40; seed++) {
      const run = buildChase(difficulty, String(seed), 2027);
      expect(run).toHaveLength(CHASE_ROUNDS);
      run.forEach((round, i) => {
        if (i) expect(round.at).toBeGreaterThan(run[i - 1].at);
        expect(round.options).toHaveLength(difficulty === "easy" ? 3 : 4);
        const times = round.options.map((c) => newYearIn(c.zone, 2027));
        expect(times.filter((time) => time === round.at)).toHaveLength(1);
        expect(new Set(times).size).toBe(times.length);
        expect(newYearIn(round.answer.zone, 2027)).toBe(round.at);
      });
    }
  });
});
