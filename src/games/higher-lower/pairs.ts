import { COUNTRIES } from "@/data/countries";
import type { Recent } from "@/games/recent";
import { hasDisputedNeighbourCount, landNeighbourCount } from "@/games/round-utils";
import { createSeededRandom } from "@/lib/random";
import type { Country } from "@/lib/types";
import { pickOne, shuffle } from "@/lib/utils";

export type Metric = "population" | "area" | "density" | "gdp" | "gdpPerHead" | "neighbors";
export const METRICS: readonly Metric[] = ["population", "area", "density", "gdp", "gdpPerHead", "neighbors"];

/** One question: is `b` higher or lower than `a`, whose value the player can see? */
export interface Comparison {
  /** Stable and speaking, e.g. "area:GHA-MNE". */
  key: string;
  metric: Metric;
  a: Country;
  b: Country;
}

/** A category stays for this many comparisons, so the number just learned is the next yardstick. */
export const STRETCH = 5;
/** Countries stay out for this many turns. */
const REST = 40;

export function metricValue(country: Country, metric: Metric): number {
  switch (metric) {
    case "population": return country.population;
    case "area": return country.area;
    case "density": return country.area > 0 ? country.population / country.area : 0;
    case "gdp": return country.gdp ?? 0;
    case "gdpPerHead": return country.population > 0 ? (country.gdp ?? 0) / country.population : 0;
    case "neighbors": return landNeighbourCount(country);
  }
}

const pools = new Map<Metric, Country[]>();
/** Everyone with a sound value. Where the number of neighbours is disputed, nobody should have to guess it. */
export function metricPool(metric: Metric): Country[] {
  let pool = pools.get(metric);
  if (!pool) {
    pool = COUNTRIES.filter((country) => metricValue(country, metric) > 0 && (metric !== "neighbors" || !hasDisputedNeighbourCount(country)));
    pools.set(metric, pool);
  }
  return pool;
}

/** Clear at first, then closer and closer: never a coin toss, never a giveaway for long. */
export function ratioWindow(index: number): { min: number; max: number } {
  if (index < 5) return { min: 1.8, max: 14 };
  if (index < 10) return { min: 1.5, max: 8 };
  if (index < 20) return { min: 1.3, max: 5 };
  return { min: 1.2, max: 3.5 };
}

function comparable(from: number, to: number, metric: Metric, index: number, widen: number): boolean {
  if (metric === "neighbors") return Math.abs(from - to) >= (index < 10 ? 2 : 1);
  const { min, max } = ratioWindow(index), ratio = Math.max(from, to) / Math.min(from, to);
  return ratio >= min && ratio <= max * widen;
}

/** Well-known countries first. */
const tierLimit = (index: number) => (index < 8 ? 2 : index < 18 ? 3 : 4);

const keyOf = (metric: Metric, a: Country, b: Country) => `${metric}:${a.cca3}-${b.cca3}`;

function challengerFor(a: Country, metric: Metric, index: number, resting: ReadonlySet<string>, asked: ReadonlySet<string>, random: () => number): Country {
  const from = metricValue(a, metric), up = random() < 0.5;
  const pool = metricPool(metric).filter((country) => country !== a && !asked.has(keyOf(metric, a, country)));
  // Very large and very small countries have few peers: widen the search step by step.
  for (const widen of [1, 1.8, 4, Infinity]) {
    const near = pool.filter((country) => country.difficulty <= tierLimit(index) && comparable(from, metricValue(country, metric), metric, index, widen));
    const fresh = near.filter((country) => !resting.has(country.cca3));
    const side = fresh.filter((country) => metricValue(country, metric) > from === up);
    if (side.length >= 2) return pickOne(side, random);
    if (fresh.length >= 3) return pickOne(fresh, random);
  }
  return pickOne(pool.filter((country) => comparable(from, metricValue(country, metric), metric, index, Infinity)), random);
}

const codesOf = (key: string) => key.split(":")[1]?.split("-") ?? [];

/**
 * An endless chain: the challenger of one comparison is the known country of
 * the next. It depends only on the seed and the history, never on the answers,
 * so the same run can be dealt again to practise its mistakes.
 */
export function comparisonChain(seed: string, recent?: Recent): (index: number) => Comparison {
  const random = createSeededRandom(`${seed}:higher-lower`);
  const chain: Comparison[] = [];
  const used = recent?.seen.slice(-REST / 2).flatMap(codesOf) ?? [];
  const asked = new Set(recent?.seen);
  const deck: Metric[] = [];
  let metric: Metric = "population";

  function nextMetric(a: Country | undefined) {
    // Two easily grasped categories open every run.
    if (!a) return pickOne(["population", "area"] as const, random);
    if (deck.length < 2) deck.push(...shuffle(METRICS, random));
    const at = deck.findIndex((candidate) => candidate !== metric && metricPool(candidate).includes(a));
    return at < 0 ? (metric === "population" ? "area" : "population") : deck.splice(at, 1)[0];
  }

  function extend() {
    const index = chain.length;
    let a = chain[index - 1]?.b;
    if (index % STRETCH === 0) metric = nextMetric(a);
    const resting = new Set(used.slice(-REST));
    a ??= pickOne(metricPool(metric).filter((country) => country.difficulty === 1 && !resting.has(country.cca3)), random);
    const b = challengerFor(a, metric, index, resting, asked, random), key = keyOf(metric, a, b);
    used.push(a.cca3, b.cca3);
    asked.add(key);
    chain.push({ key, metric, a, b });
  }

  return (index) => {
    while (chain.length <= index) extend();
    return chain[index];
  };
}

/** The comparisons with these keys, from the start of the chain. */
export function pickFromChain(deal: (index: number) => Comparison, keys: ReadonlySet<string>, limit = 800): Comparison[] {
  const found: Comparison[] = [];
  for (let index = 0; index < limit && found.length < keys.size; index++) if (keys.has(deal(index).key)) found.push(deal(index));
  return found;
}

/** Three meaningful digits and a magnitude people can picture: "33,8 Mio.", "1,4 Mio. km²", "$4.7 trillion". */
export function formatMetric(value: number, metric: Metric, locale: string): string {
  const de = locale === "de", rounded = Number(value.toPrecision(3));
  const number = new Intl.NumberFormat(de ? "de-DE" : "en-US", {
    maximumSignificantDigits: 3,
    ...(rounded >= 1e6 ? { notation: "compact", compactDisplay: de ? "short" : "long" } as const : {}),
  }).format(rounded);
  switch (metric) {
    case "area": return `${number}\u00a0km²`;
    case "density": return de ? `${number}\u00a0pro\u00a0km²` : `${number}\u00a0per\u00a0km²`;
    case "gdp":
    case "gdpPerHead": return de ? `${number}\u00a0$` : `$${number}`;
    default: return number;
  }
}

export function metricName(metric: Metric, locale: string): string {
  const de = locale === "de";
  switch (metric) {
    case "population": return de ? "Einwohner" : "Population";
    case "area": return de ? "Fläche" : "Area";
    case "density": return de ? "Bevölkerungsdichte" : "Population density";
    case "gdp": return de ? "Wirtschaftsleistung" : "Economic output";
    case "gdpPerHead": return de ? "Wirtschaftsleistung pro Kopf" : "Economic output per person";
    case "neighbors": return de ? "Nachbarländer" : "Neighbouring countries";
  }
}

/** How the larger one compares, said about the larger one: "2,4-mal so groß". */
export function comparisonText(a: number, b: number, metric: Metric, locale: string): string {
  const de = locale === "de", high = Math.max(a, b), low = Math.min(a, b);
  if (metric === "neighbors") {
    const more = high - low;
    return de ? `${more} ${more === 1 ? "Nachbar" : "Nachbarn"} mehr` : `${more} more ${more === 1 ? "neighbour" : "neighbours"}`;
  }
  const ratio = high / low;
  const times = new Intl.NumberFormat(de ? "de-DE" : "en-US", { maximumFractionDigits: ratio < 10 ? 1 : 0 }).format(ratio);
  const tail = {
    population: de ? "so viele Menschen" : "as many people",
    area: de ? "so groß" : "as large",
    density: de ? "so dicht besiedelt" : "as densely populated",
    gdp: de ? "so viel" : "as much",
    gdpPerHead: de ? "so viel pro Kopf" : "as much per person",
  }[metric];
  return de ? `${times}-mal ${tail}` : `${times} times ${tail}`;
}
