import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { DEX_POOL, DEX_SIZE, dexFacts, dexScore, dexStateOf } from "./dex";

describe("Geo-Dex mastery", () => {
  it("keeps fully unlocked and mastered countries discovered", () => {
    expect(dexStateOf({ flags: 5, capitals: 5 })).toBe("unlocked");
    expect(dexStateOf({ flags: 5, capitals: 5 })).not.toBe("locked");
  });

  it("requires twenty hits across four distinct games for mastery", () => {
    expect(dexStateOf({ flags: 20, capitals: 1, trivia: 1 })).toBe("researched");
    expect(dexStateOf({ flags: 5, capitals: 5, trivia: 5, outline: 4 })).toBe("unlocked");
    expect(dexStateOf({ flags: 5, capitals: 5, trivia: 5, outline: 5 })).toBe("mastered");
  });

  it("preserves the capped unlock score", () => {
    expect(dexScore({ flags: 99 })).toBe(5);
  });

  it("cannot skip the full unlock requirement by farming one game", () => {
    expect(dexStateOf({ flags: 99, capitals: 1, trivia: 1, outline: 1 })).toBe("researched");
  });

  it("ignores corrupted or negative persisted hit counts", () => {
    expect(dexScore({ flags: NaN, capitals: Infinity, trivia: -5 })).toBe(0);
    expect(dexStateOf({ flags: NaN, capitals: Infinity, trivia: -5 })).toBe("locked");
  });

  it("knows how many countries there are without loading them", () => {
    expect(DEX_SIZE).toBe(DEX_POOL.length);
  });

  it("names capital, currency and neighbours in the reader's language", () => {
    const value = (code: string, locale: "de" | "en", label: string) => dexFacts(getCountryByCca3(code)!, 20, locale).find((fact) => fact.label === label)?.value;
    expect([value("AUT", "de", "Hauptstadt"), value("AUT", "en", "Capital")]).toEqual(["Wien", "Vienna"]);
    expect([value("GBR", "de", "Währung"), value("GBR", "en", "Currency")]).toEqual(["Pfund", "Pound"]);
    expect(value("DEU", "de", "Nachbarn")).toBe("Österreich, Belgien, Tschechien, Dänemark und 5 mehr");
    expect(value("ISL", "de", "Nachbarn")).toBe("Keine Landgrenze");
  });
});
