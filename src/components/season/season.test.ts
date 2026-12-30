import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { adventCandles, daysToEaster, festivalsAt, SEASONS, seasonAt } from "@/lib/season";
import { customOf, EASTER_CUSTOMS } from "./easter-customs";
import { festivalStory, seasonGreeting, untilWhen, yearOfThe } from "./festival-words";

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);

describe("greeting of the home page", () => {
  it.each([
    [at(2026, 12, 24), "Frohe Feiertage", "Happy holidays"],
    [at(2026, 12, 31), "Guten Rutsch", "Happy New Year's Eve"],
    [at(2027, 1, 1), "Frohes neues Jahr 2027", "Happy New Year 2027"],
    [at(2027, 2, 4), "Bald beginnt das Jahr der Ziege", "The Year of the Goat begins soon"],
    [at(2027, 2, 6), "Frohes neues Jahr, Jahr der Ziege", "Happy New Year, Year of the Goat"],
    [at(2028, 1, 26), "Frohes neues Jahr, Jahr des Affen", "Happy New Year, Year of the Monkey"],
    [at(2027, 2, 8), "Ramadan Kareem", "Ramadan Kareem"], [at(2027, 3, 8), "Ramadan Kareem", "Ramadan Kareem"],
    [at(2027, 3, 9), "Eid Mubarak", "Eid Mubarak"], [at(2027, 3, 11), "Eid Mubarak", "Eid Mubarak"],
    [at(2031, 2, 12), "Noch 2 Tage bis zum Valentinstag", "2 days until Valentine’s Day"],
    [at(2031, 2, 13), "Morgen ist Valentinstag", "Tomorrow is Valentine’s Day"],
    [at(2027, 2, 14), "Alles Liebe zum Valentinstag", "Happy Valentine’s Day"],
    [at(2027, 3, 20), "Noch 8 Tage bis Ostern", "8 days until Easter"],
    [at(2027, 3, 21), "Morgen ist Holi", "Tomorrow is Holi"], [at(2027, 3, 22), "Happy Holi", "Happy Holi"], [at(2027, 3, 23), "Happy Holi", "Happy Holi"],
    [at(2027, 3, 24), "Noch 4 Tage bis Ostern", "4 days until Easter"],
    [at(2027, 3, 25), "Frohe Ostern", "Happy Easter"],
    [at(2027, 3, 29), "Frohe Ostern", "Happy Easter"],
    [at(2027, 4, 1), "Heute steht die Welt kopf", "The world is upside down today"],
    [at(2027, 6, 25), "Schönen Mittsommer", "Happy Midsummer"],
    [at(2027, 10, 27), "Noch 2 Tage bis Diwali", "2 days until Diwali"], [at(2027, 10, 29), "Frohes Diwali", "Happy Diwali"],
    [at(2027, 10, 26), "Noch 5 Tage bis Halloween", "5 days until Halloween"], [at(2027, 10, 31), "Happy Halloween", "Happy Halloween"],
    [at(2027, 12, 5), "Einen schönen 2. Advent", "Happy second Sunday of Advent"], [at(2027, 12, 6), "Noch 18 Tage bis Heiligabend", "18 days until Christmas Eve"],
    [at(2027, 7, 1), null, null],
  ])("%s", (date, de, en) => {
    expect(seasonGreeting(seasonAt(date), date, "de")).toBe(de);
    expect(seasonGreeting(seasonAt(date), date, "en")).toBe(en);
  });
  it("has something to say in a preview of any festival on any day", () => {
    for (const season of SEASONS) for (const date of [at(2026, 12, 30), at(2027, 8, 1), at(2027, 2, 9), at(2027, 5, 31)]) for (const locale of ["de", "en"] as const) {
      const line = seasonGreeting(season, date, locale)!;
      expect(line, `${season} ${date.toDateString()}`).toMatch(/^\S.{3,40}$/);
      expect(line).not.toMatch(/undefined|NaN|-\d/);
      expect(untilWhen(season, date, locale)).toMatch(locale === "de" ? /^Bis (Ostermontag|\d+\. \S+)$/ : /^Until (Easter Monday|\d+ \S+)$/);
      expect(festivalStory(season, date, locale) ?? "ok").not.toMatch(/undefined|NaN|Invalid/);
    }
    expect(seasonGreeting("easter", at(2027, 8, 1), "en")).toBe("Happy Easter");
  });
});

describe("words of the festivals", () => {
  it("knows the animal of the year", () => {
    expect([2024, 2025, 2026, 2027, 2028, 2031, 2032].map((year) => yearOfThe(year, "en"))).toEqual(["Dragon", "Snake", "Horse", "Goat", "Monkey", "Pig", "Rat"].map((animal) => `Year of the ${animal}`));
    expect([2025, 2026, 2027, 2029].map((year) => yearOfThe(year, "de"))).toEqual(["Jahr der Schlange", "Jahr des Pferdes", "Jahr der Ziege", "Jahr des Hahns"]);
  });
  it("lights a candle on each Sunday of Advent", () => {
    // 2027: 28 November, 5, 12 and 19 December. 2028: 3, 10, 17 and 24 December.
    expect([at(2027, 11, 27), at(2027, 11, 28), at(2027, 12, 1), at(2027, 12, 5), at(2027, 12, 12), at(2027, 12, 18), at(2027, 12, 19)].map(adventCandles)).toEqual([0, 1, 1, 2, 3, 3, 4]);
    expect([at(2028, 12, 1), at(2028, 12, 3), at(2028, 12, 23), at(2028, 12, 24)].map(adventCandles)).toEqual([0, 1, 3, 4]);
    // 25 December on a Monday leaves the shortest Advent, on a Sunday the longest.
    expect([at(2023, 12, 2), at(2023, 12, 3), at(2023, 12, 24), at(2022, 11, 27), at(2022, 12, 18)].map(adventCandles)).toEqual([0, 1, 4, 1, 4]);
  });
  it("says until when the games stay and what is being celebrated", () => {
    const now = at(2027, 2, 10);
    expect([untilWhen("ramadan", now, "de"), untilWhen("lunar", now, "en"), untilWhen("easter", now, "de"), untilWhen("newyear", at(2026, 12, 31), "de")]).toEqual(["Bis 11. März", "Until 20 February", "Bis Ostermontag", "Bis 2. Januar"]);
    expect(festivalStory("ramadan", now, "de")).toContain("voraussichtlich am 9. März");
    expect(festivalStory("lunar", now, "en")).toContain("The Year of the Goat begins on 6 February.");
    for (const season of SEASONS) for (const locale of ["de", "en"] as const) expect(festivalStory(season, now, locale)?.length ?? 200, season).toBeLessThan(330);
    // Easter has a card of its own, New Year the clock.
    expect(SEASONS.filter((season) => !festivalStory(season, now, "de"))).toEqual(["newyear", "easter"]);
  });
});

describe("Easter customs", () => {
  it("has one for every day of the theme, each on its own day", () => {
    const days: number[] = [];
    for (let day = 0; day < 366; day++) {
      const date = at(2027, 1, 1 + day);
      if (!festivalsAt(date).includes("easter")) continue;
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
