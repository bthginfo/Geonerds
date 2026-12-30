import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { BOARDS } from "./boards";
import { SEA_OF_LIGHTS_MESSAGES } from "./messages";
import { REGIONS } from "./regions";
import { OWN_NAMES, TEXTS } from "./texts";

const LOCALES = ["en", "de"] as const;
const borders = (code: string) => getCountryByCca3(code)!.borders;
const landlocked = (codes: string) => codes.split(" ").filter((code) => getCountryByCca3(code)!.landlocked).join(" ");

describe("words", () => {
  it("name every board in both languages, with a fact and without stray punctuation", () => {
    expect(Object.keys(REGIONS).sort()).toEqual(BOARDS.map((board) => board.id).sort());
    for (const [id, both] of Object.entries(REGIONS)) for (const locale of LOCALES) {
      const { name, ask, fact } = both[locale];
      expect(name.length, id).toBeGreaterThan(4);
      expect(TEXTS[locale].ask(ask).length, `${id}: the question fits into two lines`).toBeLessThanOrEqual(58);
      expect(fact, id).toMatch(/[.!]$/);
      expect(fact.length, `${id}: the fact fits into three lines`).toBeLessThanOrEqual(130);
      for (const text of [name, ask, fact]) expect(text, id).not.toMatch(/ [–—-] |·|"|\.\.\.| {2}/);
    }
    for (const locale of LOCALES) expect(new Set(BOARDS.map((board) => REGIONS[board.id][locale].name)).size).toBe(BOARDS.length);
  });

  it("have the same entries in both languages", () => {
    expect(Object.keys(TEXTS.de)).toEqual(Object.keys(TEXTS.en));
    for (const locale of LOCALES) for (const [code, { full, map }] of Object.entries(OWN_NAMES[locale])) {
      expect(getCountryByCca3(code), code).toBeDefined();
      expect(full && map.length, code).toBeTruthy();
    }
  });

  it("explain the game in the space the shell gives them", () => {
    const [en, de] = LOCALES.map((locale) => SEA_OF_LIGHTS_MESSAGES[locale]);
    expect(Object.keys(en)).toEqual(["games.sea-of-lights.name", "games.sea-of-lights.short", "howto.sea-of-lights", "seaoflights.setupNote"]);
    expect(Object.keys(de)).toEqual(Object.keys(en));
    expect(en["howto.sea-of-lights"].split("\n")).toHaveLength(de["howto.sea-of-lights"].split("\n").length);
    for (const texts of [en, de]) {
      const [idea, ...rules] = texts["howto.sea-of-lights"].split("\n");
      expect(texts["games.sea-of-lights.short"].length).toBeLessThanOrEqual(58);
      expect(idea.length).toBeLessThanOrEqual(192);
      expect(rules.length).toBeGreaterThanOrEqual(3);
      for (const rule of rules) expect(rule).toMatch(/^[^:]{2,12}: \S/);
    }
  });
});

/** The numbers in the facts, against the list of countries the site uses. */
describe("facts about neighbours", () => {
  it("count the neighbours as the data do", () => {
    const counts: Record<string, number> = { PRT: 1, QAT: 1, TUN: 2, SWZ: 2, URY: 2, CZE: 4, SVN: 4, BLR: 5, BOL: 5, CIV: 5, UZB: 5, BFA: 6, IRN: 7, MLI: 7, NER: 7, POL: 7, SAU: 7, AUT: 8, FRA: 8, ZMB: 8, DEU: 9 };
    for (const [code, count] of Object.entries(counts)) expect(borders(code).length, code).toBe(count);
    expect(borders("LSO")).toEqual(["ZAF"]);
    expect(borders("CZE")).not.toContain("HUN");
    expect(borders("GIN")).toContain("GNB");
    expect(borders("GNQ").filter((code) => ["GIN", "GNB"].includes(code))).toEqual([]);
    const southAmerica = ["ARG", "BOL", "CHL", "COL", "ECU", "GUY", "PRY", "PER", "SUR", "URY", "VEN"];
    expect(southAmerica.filter((code) => !borders("BRA").includes(code))).toEqual(["CHL", "ECU"]);
  });

  it("say who has a lamp on the board and who does not", () => {
    const on = (id: string, code: string) => borders(code).filter((other) => BOARDS.find((board) => board.id === id)!.codes.includes(other)).length;
    expect([on("delta", "POL"), on("cape", "ZMB"), on("pamir", "IRN"), on("germany", "DEU"), on("saudi", "SAU"), on("bolivia", "BOL")]).toEqual([5, 5, 4, 9, 7, 5]);
    expect([on("austria", "AUT"), on("france", "FRA")]).toEqual([7, 6]);
  });

  it("know who has no coast", () => {
    const codes = (id: string) => BOARDS.find((board) => board.id === id)!.codes.join(" ");
    expect(landlocked(codes("amber"))).toBe("CZE SVK AUT HUN");
    expect(landlocked(codes("balkans"))).toBe("MKD");
    expect(landlocked("LAO THA MMR VNM KHM MYS SGP IDN BRN PHL TLS")).toBe("LAO");
    expect(landlocked(`UZB ${borders("UZB").join(" ")}`).split(" ")).toHaveLength(6);
    expect(landlocked("BLR BFA")).toBe("BLR BFA");
  });
});
