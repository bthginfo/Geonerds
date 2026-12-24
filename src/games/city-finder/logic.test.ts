import { describe, expect, it } from "vitest";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import data from "@/data/country-cities.json";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { haversineKm } from "@/lib/utils";
import {
  MIN_CITIES, POOL_SIZE, accuracyOf, cityKey, cityName, cityPool, countryOfKeys, dealRounds, freshRounds, fullPointsRadiusKm,
  playableCountryCodes, roundedPeople, roundsFor, scaleKm, scoreGuess, unwrapLongitudes, zeroPointsRadiusKm, type City, type CityData,
} from "./logic";

const CITY_DATA = data as unknown as CityData;
const DIFFICULTIES = ["easy", "medium", "hard"] as const;
const city = (n: string, la: number, lo: number, extra: Partial<City> = {}): City => ({ n, la, lo, p: 1000, ...extra });

describe("city pools", () => {
  const deu = CITY_DATA.countries.DEU;

  it("takes the first 10 / 20 / all (≤ 40) cities per difficulty", () => {
    expect(cityPool(deu, "easy")).toEqual(deu.slice(0, 10));
    expect(cityPool(deu, "medium")).toEqual(deu.slice(0, 20));
    expect(cityPool(deu, "hard")).toEqual(deu.slice(0, 40));
    const small = CITY_DATA.countries.ISR;
    expect(cityPool(small, "easy")).toHaveLength(Math.min(10, small.length));
  });

  it("offers a country only with enough cities for the difficulty", () => {
    for (const difficulty of DIFFICULTIES) {
      const codes = playableCountryCodes(CITY_DATA.countries, difficulty);
      expect(codes.length).toBeGreaterThan(100);
      for (const code of codes) expect(CITY_DATA.countries[code].length).toBeGreaterThanOrEqual(MIN_CITIES[difficulty]);
      for (const code of Object.keys(CITY_DATA.countries)) {
        if (!codes.includes(code)) expect(CITY_DATA.countries[code].length).toBeLessThan(MIN_CITIES[difficulty]);
      }
    }
    expect(MIN_CITIES).toEqual({ easy: 5, medium: 8, hard: 10 });
    expect(POOL_SIZE).toEqual({ easy: 10, medium: 20, hard: 40 });
  });

  it("caps the round count at the pool and treats 0 as the whole pool", () => {
    expect(roundsFor(10, 5)).toBe(5);
    expect(roundsFor(10, 20)).toBe(10);
    expect(roundsFor(7, 0)).toBe(7);
    expect(dealRounds(deu, "easy", 0, "s", "DEU")).toHaveLength(10);
    expect(dealRounds(deu, "hard", 20, "s", "DEU")).toHaveLength(20);
    expect(dealRounds(deu, "medium", 0, "s", "DEU")).toHaveLength(20);
  });

  it("deals deterministically per seed and country, without repeats, from the pool only", () => {
    for (const difficulty of DIFFICULTIES) {
      for (const seed of ["a", "b", "2026-11-30", "challenge-xyz"]) {
        const first = dealRounds(deu, difficulty, 10, seed, "DEU");
        expect(dealRounds(deu, difficulty, 10, seed, "DEU")).toEqual(first);
        expect(new Set(first.map((c) => c.n)).size).toBe(first.length);
        const pool = new Set(cityPool(deu, difficulty));
        for (const entry of first) expect(pool.has(entry)).toBe(true);
      }
    }
    const orders = new Set(["1", "2", "3", "4", "5", "6"].map((seed) => dealRounds(deu, "hard", 10, seed, "DEU").map((c) => c.n).join()));
    expect(orders.size).toBeGreaterThan(4);
    // The country is part of the seed: the same seed shuffles another country differently.
    const fra = CITY_DATA.countries.FRA;
    const indexOrder = (list: City[], cities: City[]) => cities.map((c) => list.indexOf(c)).join();
    expect(indexOrder(deu, dealRounds(deu, "medium", 0, "same", "DEU"))).not.toBe(indexOrder(fra, dealRounds(fra, "medium", 0, "same", "FRA")));
  });

  it("uses the German name in German and the English one otherwise", () => {
    const munich = deu.find((c) => c.n === "Munich")!;
    expect(cityName(munich, "de")).toBe("München");
    expect(cityName(munich, "en")).toBe("Munich");
    expect(cityName(deu.find((c) => c.n === "Hamburg")!, "de")).toBe("Hamburg");
  });
});

describe("country scale", () => {
  it("is the great-circle diagonal of the pool's bounding box", () => {
    const cities = [city("A", 47, 6), city("B", 55, 15), city("C", 50, 10)];
    expect(scaleKm(cities)).toBeCloseTo(haversineKm([6, 47], [15, 55]), 6);
  });

  it("is at least 60 km", () => {
    expect(scaleKm([city("A", 49.6, 6.1), city("B", 49.61, 6.12)])).toBe(60);
    expect(scaleKm([city("A", 0, 0)])).toBe(60);
  });

  it("does not explode across the antimeridian", () => {
    const fiji = [city("Suva", -18.1, 178.4), city("East", -16.8, -179.9)];
    expect(scaleKm(fiji)).toBeLessThan(400);
    expect(unwrapLongitudes([179, -179])).toEqual([179, 181]);
  });

  it("gives plausible sizes for real pools", () => {
    expect(scaleKm(cityPool(CITY_DATA.countries.DEU, "hard"))).toBeGreaterThan(600);
    expect(scaleKm(cityPool(CITY_DATA.countries.DEU, "hard"))).toBeLessThan(1200);
    expect(scaleKm(cityPool(CITY_DATA.countries.RUS, "hard"))).toBeGreaterThan(4000);
    expect(scaleKm(cityPool(CITY_DATA.countries.CHE, "easy"))).toBeLessThan(400);
  });
});

describe("scoring", () => {
  const scale = 1000;

  it("awards full points inside max(5 km, 2% of the scale)", () => {
    expect(fullPointsRadiusKm(1000)).toBe(20);
    expect(fullPointsRadiusKm(100)).toBe(5);
    for (const difficulty of DIFFICULTIES) {
      const full = Math.round(100 * DIFFICULTY_MULTIPLIER[difficulty]);
      expect(scoreGuess(0, scale, difficulty).points).toBe(full);
      expect(scoreGuess(20, scale, difficulty).points).toBe(full);
      expect(scoreGuess(20, scale, difficulty).perfect).toBe(true);
      expect(scoreGuess(4.9, 60, difficulty).points).toBe(full);
    }
  });

  it("falls linearly to zero at 40% of the scale and never goes negative", () => {
    expect(zeroPointsRadiusKm(scale)).toBe(400);
    expect(scoreGuess(100, scale, "easy").points).toBe(75);
    expect(scoreGuess(200, scale, "easy").points).toBe(50);
    expect(scoreGuess(399, scale, "easy").points).toBe(0);
    expect(scoreGuess(400, scale, "easy").points).toBe(0);
    expect(scoreGuess(5000, scale, "hard").points).toBe(0);
    expect(scoreGuess(Number.NaN, scale, "hard").points).toBe(0);
  });

  it("applies the difficulty multiplier", () => {
    expect(scoreGuess(100, scale, "easy").points).toBe(75);
    expect(scoreGuess(100, scale, "medium").points).toBe(Math.round(75 * 1.5));
    expect(scoreGuess(100, scale, "hard").points).toBe(150);
    expect(scoreGuess(100, scale, "hard").max).toBe(200);
  });

  it("counts a round as correct from half of its maximum", () => {
    expect(scoreGuess(200, scale, "easy").correct).toBe(true);
    expect(scoreGuess(201, scale, "easy").correct).toBe(false);
    expect(accuracyOf(scoreGuess(10, scale, "easy"))).toBe("perfect");
    expect(accuracyOf(scoreGuess(150, scale, "easy"))).toBe("good");
    expect(accuracyOf(scoreGuess(300, scale, "easy"))).toBe("near");
    expect(accuracyOf(scoreGuess(600, scale, "easy"))).toBe("miss");
  });

  it("gives no points in practice but still judges the pin", () => {
    const practice = scoreGuess(10, scale, "hard", true);
    expect(practice.points).toBe(0);
    expect(practice.correct).toBe(true);
    expect(practice.share).toBe(1);
  });
});

describe("country-cities.json", () => {
  const known = new Set(COUNTRIES.map((c) => c.cca3));

  it("records its Natural Earth source", () => {
    expect(CITY_DATA.source).toMatch(/Natural Earth/);
    expect(CITY_DATA.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("only lists known countries with map geometry and 4–40 cities each", () => {
    const codes = Object.keys(CITY_DATA.countries);
    expect(codes.length).toBeGreaterThan(140);
    for (const code of codes) {
      expect(known.has(code), code).toBe(true);
      expect(getCountryByCca3(code)?.ccn3, `${code} ccn3`).toBeTruthy();
      const cities = CITY_DATA.countries[code];
      expect(cities.length, code).toBeGreaterThanOrEqual(4);
      expect(cities.length, code).toBeLessThanOrEqual(40);
    }
  });

  it("has finite coordinates, sane fields and unique names per country", () => {
    for (const [code, cities] of Object.entries(CITY_DATA.countries)) {
      const en = new Set<string>();
      const de = new Set<string>();
      for (const entry of cities) {
        expect(Number.isFinite(entry.la) && Math.abs(entry.la) <= 85, `${code} ${entry.n} lat`).toBe(true);
        expect(Number.isFinite(entry.lo) && Math.abs(entry.lo) <= 180, `${code} ${entry.n} lng`).toBe(true);
        expect(entry.n.trim().length, `${code} name`).toBeGreaterThan(0);
        expect(Number.isFinite(entry.p) && entry.p >= 0, `${code} ${entry.n} pop`).toBe(true);
        if (entry.d !== undefined) expect(entry.d).not.toBe(entry.n);
        if (entry.a) expect(entry.r, `${code} ${entry.n} needs a region`).toBeTruthy();
        expect(en.has(entry.n.toLowerCase()), `${code} duplicate ${entry.n}`).toBe(false);
        expect(de.has((entry.d ?? entry.n).toLowerCase()), `${code} duplicate German ${entry.d ?? entry.n}`).toBe(false);
        en.add(entry.n.toLowerCase());
        de.add((entry.d ?? entry.n).toLowerCase());
      }
    }
  });

  it("keeps each country's places on one map: no place far from the others", () => {
    for (const [code, cities] of Object.entries(CITY_DATA.countries)) {
      if (cities.length < 2) continue;
      for (const entry of cities) {
        const nearest = Math.min(...cities.filter((other) => other !== entry).map((other) => haversineKm([entry.lo, entry.la], [other.lo, other.la])));
        expect(nearest, `${code} ${entry.n} is isolated`).toBeLessThan(1600);
      }
    }
  });

  it("marks exactly one capital, matching the app's capital, near the front", () => {
    const expectations: Record<string, string> = { DEU: "Berlin", FRA: "Paris", USA: "Washington, D.C.", JPN: "Tokyo", AUS: "Canberra", TZA: "Dodoma", CHE: "Bern" };
    for (const [code, name] of Object.entries(expectations)) {
      const capitals = CITY_DATA.countries[code].filter((c) => c.c);
      expect(capitals.map((c) => c.n), code).toEqual([name]);
    }
    for (const [code, cities] of Object.entries(CITY_DATA.countries)) {
      const index = cities.findIndex((c) => c.c);
      if (index >= 0) expect(index, `${code} capital in the easy pool`).toBeLessThan(10);
      expect(cities.filter((c) => c.c).length, `${code} capitals`).toBeLessThanOrEqual(1);
    }
  });

  it("includes the best-known cities and leaves out far-flung overseas places", () => {
    const names = (code: string, n = 10) => CITY_DATA.countries[code].slice(0, n).map((c) => c.n);
    expect(names("FRA")).toContain("Paris");
    expect(names("USA")).toContain("New York City");
    expect(names("RUS")).toContain("Moscow");
    expect(names("GBR")).toContain("London");
    expect(names("DEU")).toEqual(expect.arrayContaining(["Berlin", "Hamburg", "Munich"]));
    expect(CITY_DATA.countries.FRA.map((c) => c.n)).not.toContain("Cayenne");
    expect(CITY_DATA.countries.USA.map((c) => c.n)).not.toContain("Honolulu");
    expect(CITY_DATA.countries.PRT.map((c) => c.n)).not.toContain("Ponta Delgada");
    expect(CITY_DATA.countries.RUS.map((c) => c.n)).not.toContain("Sevastopol");
  });
});

describe("free runs and practice", () => {
  const cities = CITY_DATA.countries.DEU;
  const keys = (list: { n: string }[]) => list.map((city) => cityKey("DEU", city));

  it("asks cities first that did not come up lately", () => {
    const first = freshRounds(cities, "medium", 10, "a", "DEU");
    expect(first).toEqual(dealRounds(cities, "medium", 10, "a", "DEU"));
    const second = freshRounds(cities, "medium", 10, "b", "DEU", { seen: keys(first), missed: [] });
    expect(keys(second).filter((key) => keys(first).includes(key))).toEqual([]);
    expect(new Set(keys(second)).size).toBe(10);
    // Missed cities come back, but only a few at a time.
    const third = freshRounds(cities, "medium", 10, "c", "DEU", { seen: keys([...first, ...second]), missed: keys(first) });
    expect(keys(third).some((key) => keys(first).includes(key))).toBe(true);
    expect(third).toHaveLength(10);
  });

  it("follows the seed alone while the history is about other countries", () => {
    expect(freshRounds(cities, "medium", 10, "a", "DEU", { seen: ["fra:Paris"], missed: ["fra:Lyon"] })).toEqual(dealRounds(cities, "medium", 10, "a", "DEU"));
  });

  it("finds the country again from the keys of missed cities", () => {
    expect(countryOfKeys(new Set(["deu:Kassel", "deu:Jena"]))).toBe("DEU");
    expect(countryOfKeys(new Set())).toBeNull();
    expect(countryOfKeys(undefined)).toBeNull();
  });
});

describe("population in words", () => {
  it("rounds an estimate to what it is worth", () => {
    const words = (people: number) => [roundedPeople(people, "de"), roundedPeople(people, "en")];
    expect(words(3_406_000)).toEqual(["3,4 Millionen", "3.4 million"]);
    expect(words(1_004_000)).toEqual(["1 Million", "1 million"]);
    expect(words(960_000)).toEqual(["1 Million", "1 million"]);
    expect(words(35_676_000)).toEqual(["36 Millionen", "36 million"]);
    expect(words(269_427)).toEqual(["270.000", "270,000"]);
    expect(words(64_300)).toEqual(["64.000", "64,000"]);
    expect(words(1_240)).toEqual(["1.200", "1,200"]);
    expect(words(12)).toEqual(["100", "100"]);
  });
});
