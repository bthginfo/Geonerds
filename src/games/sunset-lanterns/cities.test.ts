import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { distanceKm } from "@/components/globe/math";
import table from "@/data/country-cities.json";
import { getCountryByCca3 } from "@/data/countries";
import { cityFlag, cityName, landName, SUNSET_CITIES } from "./cities";

const ARAB_LEAGUE = ["DZA", "BHR", "COM", "DJI", "EGY", "IRQ", "JOR", "KWT", "LBN", "LBY", "MRT", "MAR", "OMN", "PSE", "QAT", "SAU", "SOM", "SDN", "SYR", "TUN", "ARE", "YEM"];
const towns = table.countries as Record<string, { la: number; lo: number }[] | undefined>;
/** Too far from the rest of their country for the data of the site. */
const OUTLYING: Record<string, { lat: number; lng: number }> = { Kiritimati: { lat: 1.9, lng: -157.4 }, Anchorage: { lat: 61.2, lng: -149.9 }, Honolulu: { lat: 21.3, lng: -157.9 } };
const capitals = JSON.parse(readFileSync("public/geo/capitals.json", "utf8")) as { code: string; lat: number; lng: number }[];

describe("cities of the sunset", () => {
  it("has enough of them, each once and named in both languages", () => {
    expect(SUNSET_CITIES.length).toBeGreaterThanOrEqual(100);
    expect(SUNSET_CITIES.length).toBeLessThanOrEqual(150);
    for (const locale of ["en", "de"] as const) {
      expect(new Set(SUNSET_CITIES.map((city) => cityName(city, locale))).size).toBe(SUNSET_CITIES.length);
      for (const city of SUNSET_CITIES) {
        expect(cityName(city, locale).length, city.en).toBeGreaterThan(2);
        expect(landName(city, locale), city.en).toBeTruthy();
      }
    }
  });
  it("puts them where the atlas has them", () => {
    for (const city of SUNSET_CITIES) {
      expect(getCountryByCca3(city.cca3), city.en).toBeTruthy();
      if (city.land) continue;
      // For the smallest states the site only knows the capital.
      const known = OUTLYING[city.en] ? [OUTLYING[city.en]] : towns[city.cca3]?.map(({ la, lo }) => ({ lat: la, lng: lo })) ?? capitals.filter(({ code }) => code === city.cca3);
      expect(Math.min(...known.map((place) => distanceKm(city, place))), city.en).toBeLessThan(25);
    }
  });
  it("knows a time zone that fits the longitude", () => {
    for (const city of SUNSET_CITIES) {
      const at = Date.UTC(2027, 1, 15, 12), local = new Date(new Date(at).toLocaleString("en-US", { timeZone: city.zone })).getTime(), utc = new Date(new Date(at).toLocaleString("en-US", { timeZone: "UTC" })).getTime();
      const off = (((((local - utc) / 3_600_000 - city.lng / 15) % 24) + 36) % 24) - 12;
      expect(Math.abs(off), city.en).toBeLessThan(2.6);
    }
  });
  it("covers every part of the world and every country of the Arab League", () => {
    expect(new Set(SUNSET_CITIES.map((city) => getCountryByCca3(city.cca3)!.region))).toEqual(new Set(["Africa", "Americas", "Asia", "Europe", "Oceania"]));
    for (const cca3 of ARAB_LEAGUE) expect(SUNSET_CITIES.some((city) => city.cca3 === cca3), cca3).toBe(true);
  });
  it("shows a flag only for places that are part of the country itself", () => {
    for (const city of SUNSET_CITIES) expect(Boolean(cityFlag(city)), city.en).toBe(!city.land);
  });
});
