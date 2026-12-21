import type { Country, Difficulty } from "@/lib/types";
import { landNeighbourCount } from "@/games/round-utils";
import { shuffle } from "@/lib/utils";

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

export function generateRankingRounds(pool: Country[], difficulty: Difficulty, count: number, random: () => number = Math.random): RankingRound[] {
  const size = difficulty === "easy" ? 3 : difficulty === "hard" ? 5 : 4;
  const limit = Math.min(100, Math.max(0, Number.isFinite(count) ? Math.floor(count) : 0));
  const result: RankingRound[] = [];
  const seen = new Set<string>();
  const metrics: RankingMetric[] = ["population", "area", "gdp", "density", "neighbors"];
  let cycle: RankingMetric[] = [];
  for (let attempt = 0; result.length < limit && attempt < limit * 12; attempt++) {
    if (!cycle.length) cycle = shuffle(metrics, random);
    const metric = cycle.pop()!;
    const picked: Country[] = [];
    for (const country of shuffle(pool.filter((entry) => rankingValue(entry, metric) > 0), random)) {
      const value = rankingValue(country, metric);
      const distinct = picked.every((other) => {
        const otherValue = rankingValue(other, metric);
        // Neighbour counts are small integers: any difference is a real one.
        if (metric === "neighbors") return value !== otherValue;
        return Math.max(value, otherValue) / Math.min(value, otherValue) >= MIN_RATIO[difficulty];
      });
      if (distinct) picked.push(country);
      if (picked.length === size) break;
    }
    if (picked.length < size) continue;
    const signature = `${metric}:${picked.map((country) => country.cca3).sort().join(",")}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    const dir = random() < .5 ? "desc" : "asc";
    const sorted = [...picked].sort((a, b) => (dir === "desc" ? -1 : 1) * (rankingValue(a, metric) - rankingValue(b, metric)));
    const items = shuffle(picked, random);
    // Every puzzle requires at least one actual ordering decision.
    if (items.every((country, index) => country.cca3 === sorted[index].cca3)) [items[0], items[1]] = [items[1], items[0]];
    result.push({ metric, items, sorted, dir });
  }
  return result;
}
