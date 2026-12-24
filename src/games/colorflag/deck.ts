import { DIFFICULTY_MAX_TIER, getCountryByCca2 } from "@/data/countries";
import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import type { Country, Difficulty } from "@/lib/types";
import raw from "./areas.json";
import type { PaintArea } from "./artwork";
import { paintBox, paintFamily, toLab } from "./palette";

/**
 * What there is to paint in every flag, largest area first, measured on the rendered drawings.
 * Only areas a player can see and name are asked for: the fine print of coats of arms paints itself.
 */
export const PAINT_AREAS = raw as Record<string, PaintArea[]>;

export interface PaintRound { country: Country; areas: PaintArea[]; box: string[] }

export const roundKey = (round: Pick<PaintRound, "country">) => round.country.cca3;

/** A flag with two colours is only hard when the shade itself is the question, like Qatar's maroon. */
const oddShade = (areas: readonly PaintArea[]) => areas.some(({ hex }) => {
  const family = paintFamily(hex), { l } = toLab(hex);
  return family === "red" && l < 0.48 || family === "blue" && l >= 0.6 || family === "orange" || family === "turquoise";
});

export function paintPool(difficulty: Difficulty): Country[] {
  return Object.keys(PAINT_AREAS).map((code) => getCountryByCca2(code)!).filter((country) => {
    const areas = PAINT_AREAS[country.flag], known = country.difficulty <= DIFFICULTY_MAX_TIER[difficulty];
    if (difficulty === "easy") return areas.length <= (known ? 4 : 3) && country.difficulty <= DIFFICULTY_MAX_TIER.medium;
    return difficulty === "medium" ? known && areas.length <= 5 : areas.length > 2 || oddShade(areas);
  });
}

export function paintRounds({ difficulty, count, seed, recent }: { difficulty: Difficulty; count: number; seed?: string; recent?: Recent }): PaintRound[] {
  const random = seed ? createSeededRandom(`${seed}:colorflag`) : Math.random;
  return pickFresh(paintPool(difficulty), (country) => country.cca3, count, random, recent).map((country) => {
    const areas = PAINT_AREAS[country.flag];
    // By flag, not by position: practising mistakes deals the same box again.
    return { country, areas, box: paintBox(areas.map((area) => area.hex), difficulty, seed ? createSeededRandom(`${seed}:box:${country.cca3}`) : Math.random) };
  });
}
