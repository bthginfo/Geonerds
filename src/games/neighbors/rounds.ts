import type { Country, Difficulty, Locale } from "@/lib/types";
import { COUNTRIES, countryName, getCountryByCca3, poolForDifficulty } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { formatMetric } from "@/games/higher-lower/pairs";
import type { Recent } from "@/games/recent";
import { pickQuestions } from "@/games/round-utils";
import { currencyLabel, simplifyCurrency } from "@/lib/currency";
import { isLegacyGeoSeed } from "@/lib/geo-content-version";
import { languageLabel, officialLanguages } from "@/lib/languages";
import { createSeededRandom } from "@/lib/random";
import { scoreForTrivia } from "@/lib/scoring";
import { regionLabel, subregionName } from "@/lib/regions";
import { sample, shuffle } from "@/lib/utils";

export type ClueId = "region" | "coast" | "subregion" | "population" | "area" | "language" | "currency" | "neighbours" | "capital";

export interface WhoRound {
  answer: Country;
  /** The first ones are open from the start. In a duel the rest follow in this order and some countries lack one; otherwise the player chooses. */
  clues: ClueId[];
  options: Country[];
}

/** Places on the board: vague on top, telling below, the last resort in the middle. */
export const BOARD: readonly ClueId[] = ["region", "coast", "subregion", "population", "capital", "area", "language", "currency", "neighbours"];

/** What a clue costs, as a share of the full points. */
const PRICE: Record<ClueId, number> = { coast: 0.1, region: 0.15, population: 0.15, area: 0.15, subregion: 0.25, currency: 0.3, language: 0.3, neighbours: 0.35, capital: 0.5 };

/** One vague clue is a coin toss, so a run opens two. Duels keep the single one they were created with. */
export const openingCount = (challenge: boolean) => (challenge ? 1 : 2);

/** What the country is still worth after these clues were bought. Duels count clues, as they always did. */
export function worth(bought: readonly ClueId[], difficulty: Difficulty, challenge = false): number {
  if (challenge) return scoreForTrivia(bought.length + 1, difficulty);
  const full = scoreForTrivia(1, difficulty), least = scoreForTrivia(4, difficulty);
  return Math.max(least, bought.reduce((left, clue) => left - Math.round((full * PRICE[clue]) / 5) * 5, full));
}

export const neighboursOf = (country: Country): Country[] => country.borders.map((code) => getCountryByCca3(code)).filter((entry): entry is Country => Boolean(entry));

/**
 * The states an island country looks across the sea to, nearest coasts first
 * (measured on the 1:10m map, uninhabited outposts and overseas parts left out).
 */
export const ACROSS_THE_SEA: Record<string, readonly string[]> = {
  ATG: ["KNA", "DMA"], AUS: ["PNG", "IDN", "NZL"], BHR: ["SAU", "QAT"], BHS: ["CUB", "USA", "HTI"], BRB: ["LCA", "VCT", "GRD"], COM: ["MOZ", "TZA", "MDG"], CPV: ["SEN", "MRT"],
  CUB: ["BHS", "HTI", "JAM"], CYP: ["TUR", "LBN", "SYR"], DMA: ["LCA", "ATG"], FJI: ["TON", "TUV", "VUT"], FSM: ["PLW", "PNG", "MHL"], GRD: ["VCT", "TTO", "VEN"], ISL: ["GBR", "NOR", "IRL"],
  JAM: ["CUB", "HTI"], JPN: ["RUS", "KOR"], KIR: ["NRU", "MHL", "TUV"], KNA: ["ATG", "DMA"], LCA: ["VCT", "DMA", "BRB"], LKA: ["IND", "MDV"], MDG: ["COM", "MOZ", "MUS"], MDV: ["IND", "LKA"],
  MHL: ["KIR", "FSM", "NRU"], MLT: ["ITA", "TUN"], MUS: ["MDG", "SYC"], NRU: ["KIR", "MHL"], NZL: ["AUS", "TON", "FJI"], PHL: ["MYS", "TWN", "IDN"], PLW: ["IDN", "FSM", "PHL"], SGP: ["MYS", "IDN"],
  SLB: ["PNG", "VUT"], STP: ["GNQ", "GAB"], SYC: ["MDG", "COM", "MUS"], TON: ["FJI", "WSM"], TTO: ["VEN", "GRD"], TUV: ["KIR", "FJI", "WSM"], TWN: ["CHN", "JPN", "PHL"], VCT: ["GRD", "LCA", "BRB"],
  VUT: ["SLB", "FJI"], WSM: ["TON", "FJI", "TUV"],
};

/** Up to six neighbours, the best known first; for an island those across the sea. */
export function shownNeighbours(country: Country): Country[] {
  if (country.borders.length === 0) return (ACROSS_THE_SEA[country.cca3] ?? []).map((code) => getCountryByCca3(code)).filter((entry): entry is Country => Boolean(entry));
  return neighboursOf(country).sort((a, b) => a.difficulty - b.difficulty || b.population - a.population).slice(0, 6);
}

/** Micronesia pays in US dollars; the country data lists no currency for it. */
const currencyOf = (country: Country) => country.currencies[0] ?? "United States dollar";
const close = (a: number, b: number) => Math.max(a, b) / Math.min(a, b) <= 1.3;

/** How many countries a clue leaves open: the more, the vaguer it is. */
export function spread(clue: ClueId, answer: Country): number {
  const languages = officialLanguages(answer).slice(0, 3), unit = simplifyCurrency(currencyOf(answer));
  const matches: Record<ClueId, (country: Country) => boolean> = {
    region: (country) => country.region === answer.region,
    coast: (country) => country.landlocked === answer.landlocked,
    subregion: (country) => country.subregion === answer.subregion,
    population: (country) => close(country.population, answer.population),
    area: (country) => close(country.area, answer.area),
    language: (country) => { const own = officialLanguages(country); return languages.every((language) => own.includes(language)); },
    currency: (country) => country.currencies.some((currency) => simplifyCurrency(currency) === unit),
    neighbours: (country) => country === answer,
    capital: (country) => country === answer,
  };
  return COUNTRIES.filter(matches[clue]).length;
}

/**
 * Two free clues, different ones every time but always vague for this very
 * country: "Euro" fits twenty countries, "Złoty" gives Poland away.
 */
export function openingClues(answer: Country, random: () => number): ClueId[] {
  // "Europe" next to "Western Europe" would waste one of the two, so the smaller region has to be bought.
  const vague = BOARD.filter((clue) => clue !== "subregion" && spread(clue, answer) > 2)
    .sort((a, b) => spread(b, answer) - spread(a, answer)).slice(0, 4);
  return sample(vague, openingCount(false), random);
}

/** Neighbours and regional rivals among the choices, so that the clues are needed. */
function rivals(answer: Country, pool: readonly Country[], difficulty: Difficulty, random: () => number): Country[] {
  const rest = pool.filter((country) => country !== answer);
  const region = rest.filter((country) => country.region === answer.region), subregion = region.filter((country) => country.subregion === answer.subregion);
  const picked = difficulty === "hard" ? sample(subregion, 2, random) : sample(region, difficulty === "easy" ? 1 : 2, random);
  const more = (from: readonly Country[], count: number) => { picked.push(...sample(from.filter((country) => !picked.includes(country)), count, random)); };
  if (difficulty === "hard") more(region, 3 - picked.length);
  more(rest, 3 - picked.length);
  return picked;
}

/** The dealing of duels as it was when they were created: both sides, and every open invitation, must get the same board. */
function duelRound(answer: Country, pool: readonly Country[], difficulty: Difficulty, seed: string | undefined, random: () => number): WhoRound {
  let clues: ClueId[] = ["region", "coast"];
  if (answer.subregion) clues.push("subregion");
  if (answer.population > 0) clues.push("population");
  if (answer.area > 0) clues.push("area");
  if (!isLegacyGeoSeed(seed)) clues = shuffle(clues, random);
  if (answer.languages.length > 0) clues.push("language");
  if (answer.currencies.length > 0) clues.push("currency");
  if (neighboursOf(answer).length > 0) clues.push("neighbours");
  if (answer.capital) clues.push("capital");
  const others = pool.filter((country) => country !== answer), near = others.filter((country) => country.region === answer.region);
  const distractors = sample(difficulty === "hard" && near.length >= 3 ? near : others, 3, random);
  return { answer, clues, options: shuffle([answer, ...distractors], random) };
}

function runClues(answer: Country, random: () => number): ClueId[] {
  const opening = openingClues(answer, random);
  return [...opening, ...BOARD.filter((clue) => !opening.includes(clue))];
}

export function whoRounds({ difficulty, count, scope, seed, recent, challenge = false }: { difficulty: Difficulty; count: number; scope?: string; seed?: string; recent?: Recent; challenge?: boolean }): WhoRound[] {
  const random = seed ? createSeededRandom(seed) : Math.random;
  const pool = poolForDifficulty(difficulty).filter((country) => !scope || country.region === scope);
  const candidates = pool.filter((country) => country.region && (country.languages.length > 0 || country.currencies.length > 0));
  return pickQuestions(candidates, count === 0 ? candidates.length : count, random, challenge ? undefined : recent).map((answer) => (challenge
    ? duelRound(answer, pool, difficulty, seed, random)
    : { answer, clues: runClues(answer, random), options: shuffle([answer, ...rivals(answer, pool, difficulty, random)], random) }));
}

/** Name of the clue. Only the open card says that a country has no neighbours by land. */
export function clueName(clue: ClueId, answer: Country, locale: Locale, open: boolean): string {
  const de = locale === "de";
  const names: Record<ClueId, string> = de
    ? { region: "Erdteil", coast: "Küste", subregion: "Region", population: "Einwohner", capital: "Hauptstadt", area: "Fläche", language: "Sprache", currency: "Währung", neighbours: "Nachbarn" }
    : { region: "Continent", coast: "Coast", subregion: "Region", population: "People", capital: "Capital", area: "Area", language: "Language", currency: "Currency", neighbours: "Neighbours" };
  return open && clue === "neighbours" && answer.borders.length === 0 ? (de ? "Übers Meer" : "Across the sea") : names[clue];
}

/** The clue in words. */
export function clueText(clue: ClueId, answer: Country, locale: Locale): string {
  const de = locale === "de";
  switch (clue) {
    case "region": return regionLabel(answer.region, locale);
    case "coast": return answer.landlocked ? (de ? "Kein Zugang zum Meer" : "Landlocked") : de ? "Liegt am Meer" : "Has a coast";
    case "subregion": return subregionName(answer.subregion, locale);
    case "population": return formatMetric(answer.population, "population", locale);
    case "area": return formatMetric(answer.area, "area", locale);
    case "language": return officialLanguages(answer).slice(0, 3).map((name) => languageLabel(name, locale)).join(", ");
    case "currency": return currencyLabel(currencyOf(answer), locale);
    case "neighbours": { const list = shownNeighbours(answer), more = answer.borders.length - list.length; return list.map((country) => countryName(country, locale)).join(", ") + (more > 0 ? (de ? ` und ${more} mehr` : ` and ${more} more`) : ""); }
    case "capital": return answer.capital ? capitalLabel(answer, locale) : "–";
  }
}
