import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { daysToEaster, seasonAt } from "@/lib/season";
import { customOf, EASTER_CUSTOMS } from "./easter-customs";
import { seasonGreeting } from "./greeting";

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);

describe("greeting of the home page", () => {
  it.each([
    [at(2026, 12, 24), "Frohe Feiertage", "Happy holidays"],
    [at(2026, 12, 31), "Guten Rutsch", "Happy New Year's Eve"],
    [at(2027, 1, 1), "Frohes neues Jahr 2027", "Happy New Year 2027"],
    [at(2027, 3, 20), "Noch 8 Tage bis Ostern", "8 days until Easter"],
    [at(2027, 3, 24), "Noch 4 Tage bis Ostern", "4 days until Easter"],
    [at(2027, 3, 25), "Frohe Ostern", "Happy Easter"],
    [at(2027, 3, 29), "Frohe Ostern", "Happy Easter"],
    [at(2027, 6, 1), null, null],
  ])("%s", (date, de, en) => {
    expect(seasonGreeting(seasonAt(date), date, "de")).toBe(de);
    expect(seasonGreeting(seasonAt(date), date, "en")).toBe(en);
  });
  it("wishes a happy Easter in a preview at any time of the year", () => {
    for (const date of [at(2026, 12, 30), at(2027, 8, 1)]) expect(seasonGreeting("easter", date, "en")).toBe("Happy Easter");
  });
});

describe("Easter customs", () => {
  it("has one for every day of the theme, each on its own day", () => {
    const days: number[] = [];
    for (let day = 0; day < 366; day++) {
      const date = at(2027, 1, 1 + day);
      if (seasonAt(date) !== "easter") continue;
      const custom = customOf(daysToEaster(date), date);
      expect(custom.day + daysToEaster(date)).toBe(0);
      days.push(custom.day);
    }
    expect(days).toEqual(EASTER_CUSTOMS.map((custom) => custom.day));
    expect(new Set(EASTER_CUSTOMS.map((custom) => custom.country)).size).toBe(EASTER_CUSTOMS.length);
  });
  it("offers three different countries and never gives the answer away", () => {
    for (const { country, others, ask, tell } of EASTER_CUSTOMS) {
      expect(new Set([country, ...others]).size).toBe(3);
      for (const code of [country, ...others]) expect(getCountryByCca3(code), code).toBeDefined();
      const names = getCountryByCca3(country)!.name;
      expect(ask.de).not.toContain(names.de);
      expect(ask.en).not.toContain(names.en);
      for (const text of [tell.de, tell.en]) expect(text.length).toBeLessThan(170);
    }
  });
  it("shows some custom in a preview", () => expect(EASTER_CUSTOMS).toContain(customOf(-269, at(2026, 12, 30))));
});
