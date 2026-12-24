import type { Country, Difficulty } from "@/lib/types";
import type { Recent } from "@/games/recent";
import { landNeighbourCount } from "@/games/round-utils";
import { sample, shuffle } from "@/lib/utils";

export type RankingMetric = "population" | "area" | "gdp" | "density" | "neighbors";
export interface RankingRound {
  metric: RankingMetric;
  items: Country[];
  sorted: Country[];
  dir: "desc" | "asc";
}

export function rankingValue(country: Country, metric: RankingMetric): number {
  if (metric === "gdp") return country.gdp ?? 0;
  if (metric === "neighbors") return landNeighbourCount(country);
  if (metric === "density") return country.area > 0 ? country.population / country.area : 0;
  return country[metric];
}

/** Neighbouring values must differ by this factor, otherwise the order is a coin toss nobody can know. */
const MIN_RATIO: Record<Difficulty, number> = { easy: 1.6, medium: 1.3, hard: 1.1 };

const SIZE: Record<Difficulty, number> = { easy: 3, medium: 4, hard: 5 };
const METRICS: readonly RankingMetric[] = ["population", "area", "gdp", "density", "neighbors"];
/** At most this share of a run brings back puzzles that went wrong before. */
const MISSED_SHARE = 0.2;

/** Names a puzzle: the statistic and its countries, whatever order they are shown in. */
export const rankingKey = (metric: RankingMetric, countries: readonly Country[]) => `${metric}:${countries.map((country) => country.cca3).sort().join(",")}`;

/** Whether the order can be known: no two values are too close to each other. */
function isClear(countries: readonly Country[], metric: RankingMetric, difficulty: Difficulty): boolean {
  const values = countries.map((country) => rankingValue(country, metric)).sort((a, b) => a - b);
  // Neighbour counts are small integers: any difference is a real one.
  return values[0] > 0 && values.every((value, index) => index === 0 || (metric === "neighbors" ? value !== values[index - 1] : value / values[index - 1] >= MIN_RATIO[difficulty]));
}

function buildRound(metric: RankingMetric, picked: readonly Country[], random: () => number): RankingRound {
  const dir = random() < .5 ? "desc" : "asc";
  const sorted = [...picked].sort((a, b) => (dir === "desc" ? -1 : 1) * (rankingValue(a, metric) - rankingValue(b, metric)));
  const items = shuffle(picked, random);
  // Every puzzle requires at least one actual ordering decision, whichever end is on top.
  const solved = (order: readonly Country[]) => items.every((country, index) => country.cca3 === order[index].cca3);
  if (solved(sorted) || solved([...sorted].reverse())) [items[0], items[1]] = [items[1], items[0]];
  return { metric, items, sorted, dir };
}

/** Puzzles from the list of mistakes that still fit this level. */
function missedRounds(pool: readonly Country[], difficulty: Difficulty, count: number, random: () => number, recent?: Recent): RankingRound[] {
  if (!recent?.missed.length || count < 1) return [];
  const byCode = new Map(pool.map((country) => [country.cca3, country]));
  const puzzles = recent.missed.flatMap((key) => {
    const [name, codes = ""] = key.split(":");
    const metric = METRICS.find((entry) => entry === name), countries = codes.split(",").flatMap((code) => byCode.get(code) ?? []);
    return metric && countries.length === SIZE[difficulty] && isClear(countries, metric, difficulty) ? [{ metric, countries }] : [];
  });
  return sample(puzzles, count, random).map(({ metric, countries }) => buildRound(metric, countries, random));
}

export function generateRankingRounds(pool: Country[], difficulty: Difficulty, count: number, random: () => number = Math.random, recent?: Recent): RankingRound[] {
  const size = SIZE[difficulty];
  const limit = Math.min(100, Math.max(0, Number.isFinite(count) ? Math.floor(count) : 0));
  const back = missedRounds(pool, difficulty, Math.floor(limit * MISSED_SHARE), random, recent);
  const result: RankingRound[] = [];
  const seen = new Set([...(recent?.seen ?? []), ...back.map((round) => rankingKey(round.metric, round.items))]);
  let cycle: RankingMetric[] = [];
  for (let attempt = 0; back.length + result.length < limit && attempt < limit * 12; attempt++) {
    if (!cycle.length) cycle = shuffle(METRICS, random);
    const metric = cycle.pop()!;
    const picked: Country[] = [];
    for (const country of shuffle(pool.filter((entry) => rankingValue(entry, metric) > 0), random)) {
      if (picked.length && !isClear([...picked, country], metric, difficulty)) continue;
      picked.push(country);
      if (picked.length === size) break;
    }
    if (picked.length < size) continue;
    const signature = rankingKey(metric, picked);
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push(buildRound(metric, picked, random));
  }
  // Old mistakes come up anywhere but first: nobody wants to start with a failure.
  for (const round of back) result.splice(result.length ? 1 + Math.floor(random() * result.length) : 0, 0, round);
  return result;
}
