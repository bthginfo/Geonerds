import { describe, expect, it } from "vitest";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { cityName, SUNSET_CITIES } from "./cities";
import { FACTS } from "./facts";
import { SUNSET_LANTERNS_MESSAGES } from "./messages";
import { buildRun } from "./run";
import type { Day } from "./sun";
import { TEXTS } from "./texts";
import { whyOf } from "./why";

const LOCALES = ["en", "de"] as const;
const DAYS: Day[] = [{ year: 2027, month: 2, day: 15 }, { year: 2027, month: 6, day: 21 }, { year: 2030, month: 12, day: 26 }];

describe("facts about the cities", () => {
  it("belong to cities of the game and are short in both languages", () => {
    const names = new Set(SUNSET_CITIES.map((city) => city.en));
    for (const [city, fact] of Object.entries(FACTS)) {
      expect(names.has(city), city).toBe(true);
      for (const locale of LOCALES) {
        expect(fact[locale].length, `${city} ${locale}`).toBeGreaterThan(40);
        expect(fact[locale].length, `${city} ${locale}`).toBeLessThanOrEqual(125);
        expect(fact[locale], city).toMatch(/[.!]$/);
      }
      expect(fact.de).not.toBe(fact.en);
      // German text with German quotation marks.
      expect(fact.de).not.toMatch(/["”]|\s–\s/);
    }
  });
});

describe("why a city comes first", () => {
  const say = (locale: "en" | "de", why: ReturnType<typeof whyOf>) => TEXTS[locale].why(why, { name: (city) => cityName(city, locale), month: "September", time: () => "21:34" });
  it("has a short sentence for every answer", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (const day of DAYS) for (let seed = 0; seed < 4; seed++) for (const round of buildRun(difficulty, `w${seed}`, day)) for (const picked of [undefined, ...round.options]) for (const locale of LOCALES) {
      const text = say(locale, whyOf(round, day, picked));
      expect(text).not.toMatch(/undefined|NaN|null|  /);
      expect(text.length, text).toBeLessThanOrEqual(150);
      if (picked && picked !== round.answer) expect(text).toContain(cityName(picked, locale));
    }
  });
  it("names the season when the map would mislead", () => {
    const at = (en: string) => SUNSET_CITIES.find((city) => city.en === en)!;
    const round = (answer: string, other: string, day: Day) => {
      const cities = [at(answer), at(other)];
      return whyOf({ answer: cities[0], options: cities, at: Date.UTC(day.year, day.month - 1, day.day, 15), from: 0, view: { lat: 0, lng: 0 } }, day, cities[1]);
    };
    // Cape Town lies west of Moscow, but not of Rome.
    expect(round("Rome", "Cape Town", DAYS[2])).toMatchObject({ kind: "latitude", side: "east", later: "south" });
    expect(round("Cape Town", "Istanbul", DAYS[1])).toMatchObject({ kind: "latitude", side: "east", later: "north" });
    expect(round("Moscow", "Cape Town", DAYS[2])).toMatchObject({ kind: "west" });
  });
  it("compares the place with the other end of its year", () => {
    const day = DAYS[0], athens = buildRun("easy", "x", day)[0];
    const city = (en: string) => SUNSET_CITIES.find((c) => c.en === en)!;
    const alone = (en: string, hour: number) => whyOf({ ...athens, answer: city(en), options: [city(en)], at: Date.UTC(2027, 1, 15, hour) }, day);
    expect(alone("Berlin", 16)).toMatchObject({ kind: "season", month: 6, later: true });
    expect(alone("Melbourne", 9)).toMatchObject({ kind: "season", month: 6, later: false });
    expect(alone("Nairobi", 16)).toEqual({ kind: "equator" });
    // A place without sunset at both solstices has to have a fact of its own.
    for (const { en, lat } of SUNSET_CITIES) if (!FACTS[en]) expect(alone(en, 12).kind === "equator", en).toBe(Math.abs(lat) < 9);
  });
});

describe("words of the game", () => {
  it("exist in both languages", () => {
    expect(Object.keys(TEXTS.de)).toEqual(Object.keys(TEXTS.en));
    for (const locale of LOCALES) {
      const messages = SUNSET_LANTERNS_MESSAGES[locale];
      expect(Object.keys(messages)).toEqual(["games.sunset-lanterns.name", "games.sunset-lanterns.short", "howto.sunset-lanterns", "sunsetlanterns.setupNote"]);
      expect(messages["games.sunset-lanterns.short"].length).toBeLessThanOrEqual(58);
      const [lead, ...rules] = messages["howto.sunset-lanterns"].split("\n");
      expect(lead.length).toBeLessThanOrEqual(192);
      expect(rules).toHaveLength(SUNSET_LANTERNS_MESSAGES.en["howto.sunset-lanterns"].split("\n").length - 1);
      for (const rule of rules) expect(rule).toMatch(/^[^:]{2,12}: \S/);
      for (const minutes of [0, 1, 34, 60, 61, 156]) expect(TEXTS[locale].later(minutes)).toBeTruthy();
    }
    expect(TEXTS.de.later(156)).toBe("2 Std. 36 Min. später");
    expect(TEXTS.en.later(120)).toBe("2 h later");
  });
});
