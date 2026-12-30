import { describe, expect, it } from "vitest";
import type { Locale } from "@/lib/types";
import { WINDS } from "./compass";
import { GHOSTS } from "./ghosts";
import { GHOST_COUNTRIES_MESSAGES } from "./messages";
import { oilFor } from "./points";
import { TEXTS } from "./texts";

const LOCALES: Locale[] = ["en", "de"];
/** Every text of the game with names and numbers as they can occur. */
function samples(locale: Locale): string[] {
  const x = TEXTS[locale], country = locale === "de" ? "St. Vincent und die Grenadinen" : "St Vincent and the Grenadines";
  return [
    ...GHOSTS.flatMap((ghost) => [x.was(ghost[locale].as ?? ghost[locale].name, Boolean(ghost.we)), ghost[locale].ask ?? (ghost.today.length > 1 ? x.askMany(ghost.today.length) : x.ask[ghost.ask](Boolean(ghost.we)))]),
    ...WINDS.flatMap((wind) => [x.noFurther(country, wind), x.noClose(country, wind), x.land(3, 17, wind)]),
    x.no(country), x.yes(country, 2), x.also(country, 2), x.alreadyFound(country), x.alreadyWrong(country), x.oilLeft(1), x.oilLeft(2), x.oil(2, 3), x.last(5), x.leftOf(2, 7), x.list([country, "Mali", "Benin"]),
    x.missing("Mali"), x.missingMany(5), x.foundMany(15), x.manyCountries(15, "A", "B"), x.land(1, 2, null), x.landFound(country), x.landWrong(country), x.overseas.guiana, x.overseas.islands,
    ...Object.values(x).filter((value): value is string => typeof value === "string"),
  ];
}

describe("words", () => {
  it("explain the game in the form every game uses", () => {
    const [en, de] = LOCALES.map((locale) => {
      const all = GHOST_COUNTRIES_MESSAGES[locale], [first, ...rules] = all["howto.ghost-countries"].split("\n");
      expect(Object.keys(all)).toEqual(["games.ghost-countries.name", "games.ghost-countries.short", "howto.ghost-countries", "ghostcountries.setupNote"]);
      expect(all["games.ghost-countries.short"].length).toBeLessThanOrEqual(58);
      expect(first.length, first).toBeLessThanOrEqual(192);
      for (const rule of rules) expect(rule).toMatch(/^[^:]{2,12}: \S.+[.!?]$/);
      return rules.length;
    });
    expect(en).toBe(de);
  });

  it("follow the house style in both languages", () => {
    for (const locale of LOCALES) for (const text of [...samples(locale), ...Object.values(GHOST_COUNTRIES_MESSAGES[locale]).join("\n").split("\n")]) {
      expect(text).toBeTruthy();
      expect(text).not.toMatch(/undefined|NaN| {2}|\.\.| [–—-] |·|→|["']/);
      if (locale === "en") expect(text).not.toMatch(/[„äöüß]/);
    }
  });

  it("say how much oil there really is", () => {
    const big = oilFor({ boss: true }), small = oilFor({}), names = { en: ["", "one", "two", "three", "four", "five"], de: ["", "einen", "zwei", "drei", "vier", "fünf"] };
    for (const locale of LOCALES) {
      const line = GHOST_COUNTRIES_MESSAGES[locale]["howto.ghost-countries"].split("\n").find((rule) => /^(Lantern|Laterne)/.test(rule))!;
      expect(line).toContain(names[locale][small]);
      expect(line).toContain(names[locale][big]);
    }
  });
});
