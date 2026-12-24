import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { themeNote, whyNot } from "./notes";
import { decoys, defensible, generateThemes, RANKINGS, themeFamily, type Theme } from "./themes";
import { completedName, readName } from "./typing";
import { createSeededRandom } from "@/lib/random";
import { landNeighbourCount } from "@/games/round-utils";

describe("complete Name All answer sets", () => {
  it.each(["easy", "medium", "hard"] as const)("uses complete border and language sets on %s", (difficulty) => {
    for (const locale of ["en", "de"] as const) {
      const themes = generateThemes(difficulty, locale, Infinity, "type");
      expect(themes.length).toBeGreaterThan(8);
      expect(new Set(themes.map((theme) => theme.id)).size).toBe(themes.length);
      for (const theme of themes) {
        expect(theme.targets.every((code) => !!getCountryByCca3(code))).toBe(true);
        expect(new Set(theme.targets).size).toBe(theme.targets.length);
        if (theme.id.startsWith("borders-")) {
          const country = getCountryByCca3(theme.id.slice(8))!;
          expect([...theme.targets].sort()).toEqual(country.borders.filter((code) => !!getCountryByCca3(code)).sort());
        }
      }
    }
  });

  it("includes Vatican City in the smallest-country theme", () => {
    const themes = generateThemes("hard", "en", Infinity);
    expect(themes.find((theme) => theme.id === "smallest")?.targets).toContain("VAT");
  });

  it("adds complete regional neighbour-count sets, not selected examples", () => {
    const themes = generateThemes("hard", "en", Infinity, "type", createSeededRandom("new-themes"));
    const added = themes.filter((theme) => theme.id.startsWith("neighbour-count-"));
    expect(added.length).toBeGreaterThan(4);
    for (const theme of added) {
      const [, , region, count] = theme.id.split("-");
      expect([...theme.targets].sort()).toEqual(COUNTRIES.filter((country) => country.region === region &&
        landNeighbourCount(country) === Number(count)).map((country) => country.cca3).sort());
    }
  });

  it("adds complete coastline groups, localizes subregions and replays a seeded run", () => {
    const themes = generateThemes("easy", "de", Infinity, "choice", createSeededRandom("coasts"));
    expect(themes.find((theme) => theme.id === "geo-red-sea")?.targets.sort()).toEqual(["DJI", "EGY", "ERI", "ISR", "JOR", "SAU", "SDN", "YEM"].sort());
    expect(themes.find((theme) => theme.id === "geo-caspian-sea")?.targets).toHaveLength(5);
    expect(themes.some((theme) => [...theme.targets].sort().join(",") === ["BLZ", "CRI", "SLV", "GTM", "HND", "NIC", "PAN"].sort().join(","))).toBe(true);
    expect(themes.some((theme) => theme.title.includes("Western Europe"))).toBe(false);
    expect(generateThemes("hard", "en", 10, "type", createSeededRandom("same")))
      .toEqual(generateThemes("hard", "en", 10, "type", createSeededRandom("same")));
  });

  it("lists every country with German as a national official language", () => {
    const german = generateThemes("medium", "en", Infinity).find((theme) => theme.id === "lang-german");
    expect([...german!.targets].sort()).toEqual(["AUT", "BEL", "CHE", "DEU", "LIE", "LUX"]);
  });

  it("asks no contested European subregions and keeps the early levels answerable", () => {
    for (const difficulty of ["easy", "medium", "hard"] as const) {
      const themes = generateThemes(difficulty, "en", Infinity);
      expect(themes.length).toBeGreaterThan(20);
      expect(themes.some((theme) => /Eastern Europe|Central Europe|Southeast Europe/.test(theme.title))).toBe(false);
      if (difficulty === "hard") continue;
      expect(themes.some((theme) => theme.id.startsWith("neighbour-count-"))).toBe(false);
    }
    expect(Math.max(...generateThemes("easy", "en", Infinity).map((theme) => theme.targets.length))).toBeLessThanOrEqual(8);
  });
});

const every = (locale: "de" | "en" = "de"): Theme[] => {
  const all = new Map<string, Theme>();
  for (const difficulty of ["easy", "medium", "hard"] as const) for (const mode of ["choice", "type"] as const) for (const theme of generateThemes(difficulty, locale, Infinity, mode)) all.set(`${theme.id}:${theme.targets.length}`, theme);
  return [...all.values()];
};

describe("Name All boards", () => {
  it("mixes kinds of sets and prefers ones not seen lately", () => {
    for (let run = 0; run < 40; run++) {
      const themes = generateThemes("medium", "de", 10, "choice", createSeededRandom(`mix-${run}`));
      expect(themes).toHaveLength(10);
      const kinds = new Map<string, number>();
      for (const theme of themes) kinds.set(themeFamily(theme.id), (kinds.get(themeFamily(theme.id)) ?? 0) + 1);
      expect(Math.max(...kinds.values())).toBeLessThanOrEqual(3);
    }
    const first = generateThemes("easy", "de", 10, "choice", createSeededRandom("one")).map((theme) => theme.id);
    const again = generateThemes("easy", "de", 10, "choice", createSeededRandom("two"), { seen: first, missed: [] }).map((theme) => theme.id);
    expect(again.filter((id) => first.includes(id)).length).toBeLessThanOrEqual(2);
  });

  it("offers wrong countries that are clearly wrong", () => {
    for (const difficulty of ["easy", "medium", "hard"] as const) for (const theme of generateThemes(difficulty, "de", Infinity)) {
      const wrong = decoys(theme, difficulty, "de", createSeededRandom(theme.id));
      expect(new Set(wrong).size, theme.id).toBe(wrong.length);
      expect(wrong.length).toBeGreaterThanOrEqual(6);
      expect(theme.targets.length + wrong.length).toBeLessThanOrEqual(24);
      for (const code of wrong) {
        expect(theme.targets, `${theme.id} ${code}`).not.toContain(code);
        expect(defensible(theme, getCountryByCca3(code)!)).toBe(false);
        expect(theme.id).not.toBe(`borders-${code}`);
      }
    }
  });

  it("says for every country why it does not belong", () => {
    for (const locale of ["de", "en"] as const) for (const theme of every(locale)) for (const country of COUNTRIES) {
      if (theme.targets.includes(country.cca3)) continue;
      const reason = whyNot(theme.id, country, locale);
      expect(reason.length, `${theme.id} ${country.cca3}`).toBeGreaterThan(2);
      expect(reason.length, `${theme.id} ${country.cca3} ${reason}`).toBeLessThan(64);
      expect(reason).not.toMatch(/undefined|null|NaN/);
    }
    const reason = (id: string, code: string) => whyNot(id, getCountryByCca3(code)!, "de");
    expect(reason("geo-baltic-sea", "NOR")).toBe("keine Ostseeküste");
    expect(reason("landlocked-Europe", "FRA")).toBe("mit Küste");
    expect(reason("landlocked-Europe", "MNG")).toBe("in Asien");
    expect(reason("capletter-B", "BGR")).toBe("Hauptstadt Sofia");
    expect(reason("borders-DEU", "ESP")).toBe("kein Nachbarland");
    expect(reason("no-borders-Asia", "THA")).toMatch(/^Landnachbar /);
    expect(reason("euro", "POL")).toBe("Währung Złoty");
  });

  it("ranks the lists in order", () => {
    for (const [id] of Object.entries(RANKINGS)) {
      const theme = generateThemes("hard", "de", Infinity).find((entry) => entry.id === id)!;
      expect(theme.targets.map((code) => Number(/\d+/.exec(themeNote(id, getCountryByCca3(code)!, "de")!)![0]))).toEqual(theme.targets.map((_, place) => place + 1));
    }
  });

  it("speaks German about countries with an article", () => {
    const titles = every().filter((theme) => theme.id.startsWith("borders-")).map((theme) => theme.title);
    expect(titles).toContain("Nachbarländer der Schweiz");
    expect(titles.some((title) => /von (?:Schweiz|Türkei|Ukraine|Iran|Kongo)/.test(title))).toBe(false);
  });

  it("recognises a name as soon as it is complete, but not while a longer one is possible", () => {
    expect(completedName("Deutschland")).toBe("DEU");
    expect(completedName("frankreich")).toBe("FRA");
    expect(completedName("Österreich")).toBe("AUT");
    expect(completedName("Niger")).toBeNull();
    expect(completedName("Nigeria")).toBe("NGA");
    expect(completedName("Guinea")).toBeNull();
    expect(completedName("Deutschlan")).toBeNull();
    expect(readName("Niger", ["NGA"])).toEqual({ code: "NER" });
    expect(readName("Niger", ["NER"])).toEqual({ code: "NER" });
    expect(readName("Deutshland", ["DEU"])).toEqual({ code: "DEU" });
    expect(readName("Bananenstaat", ["DEU"])).toBeNull();
  });
});
