import type { Country, Difficulty } from "@/lib/types";
import { sample, shuffle } from "@/lib/utils";
import { countryKey, pickFresh, type Recent } from "./recent";

/** Pick `count` unique countries to ask about; with a history, those not seen lately first. */
export function pickQuestions(pool: Country[], count: number, random: () => number = Math.random, recent?: Recent): Country[] {
  return pickFresh(pool, countryKey, count, random, recent);
}

/**
 * Build a set of `n` answer options: the correct country plus distractors.
 * On harder difficulties, distractors are drawn from the same region to be trickier.
 */
export function makeChoices(
  answer: Country,
  pool: Country[],
  difficulty: Difficulty,
  n = 4,
  random: () => number = Math.random
): Country[] {
  const others = pool.filter((c) => c.cca3 !== answer.cca3);
  let distractors: Country[] = [];

  if (difficulty !== "easy") {
    const sameRegion = others.filter((c) => c.subregion === answer.subregion);
    distractors = sample(sameRegion, n - 1, random);
  }
  if (distractors.length < n - 1) {
    const remaining = others.filter((c) => !distractors.includes(c));
    distractors = [...distractors, ...sample(remaining, n - 1 - distractors.length, random)];
  }

  return shuffle([answer, ...distractors], random);
}

export const ROUNDS_PER_GAME = 12;

/** Flags a player cannot tell apart on screen: only the shade or proportions differ. */
const FLAG_TWINS: Record<string, string> = { IDN: "MCO", MCO: "IDN", ROU: "TCD", TCD: "ROU" };

export function flagTwin(cca3: string): string | undefined {
  return FLAG_TWINS[cca3];
}

/**
 * Never offer a flag's twin as a competing answer. Works after the options were
 * drawn, so it does not consume randomness and seeded runs keep their stream.
 */
export function withoutFlagTwin(answer: Country, choices: Country[], pool: readonly Country[]): Country[] {
  const twin = flagTwin(answer.cca3);
  if (!twin || !choices.some((country) => country.cca3 === twin)) return choices;
  const used = new Set(choices.map((country) => country.cca3));
  const spare = pool.find((country) => country.region === answer.region && !used.has(country.cca3))
    ?? pool.find((country) => !used.has(country.cca3));
  return spare
    ? choices.map((country) => country.cca3 === twin ? spare : country)
    : choices.filter((country) => country.cca3 !== twin);
}

/** Border entries that are not separate countries. */
const TERRITORY_BORDERS = new Set(["HKG", "MAC", "GIB"]);

/** Number of neighbouring countries (China 14, not 16 with Hong Kong and Macau). */
export function landNeighbourCount(country: Country): number {
  return country.borders.filter((code) => !TERRITORY_BORDERS.has(code)).length;
}

/** Hans Island (Denmark/Canada since 2022) and overseas France: textbooks and players disagree on the count. */
const DISPUTED_COUNT = new Set(["FRA", "DNK", "CAN"]);

/** The exact number also depends on Kosovo, Western Sahara or French Guiana: never ask for it. */
export function hasDisputedNeighbourCount(country: Country): boolean {
  return DISPUTED_COUNT.has(country.cca3) || country.borders.some((code) => code === "UNK" || code === "ESH" || code === "GUF");
}

/** Second continent a transcontinental country can be placed on. */
const SECOND_REGION: Record<string, string> = {
  RUS: "Asia", TUR: "Europe", KAZ: "Europe", GEO: "Europe", AZE: "Europe", ARM: "Europe", CYP: "Asia", EGY: "Asia", IDN: "Oceania", TLS: "Oceania",
};

export function secondRegion(country: Country): string | undefined {
  return SECOND_REGION[country.cca3];
}

/** Countries on both sides of the equator: not a fair "northern" counterexample. */
const EQUATOR_COUNTRIES = new Set(["ECU", "COL", "BRA", "STP", "GAB", "COG", "COD", "UGA", "KEN", "SOM", "MDV", "IDN", "KIR"]);

export function crossesEquator(country: Country): boolean {
  return EQUATOR_COUNTRIES.has(country.cca3);
}
