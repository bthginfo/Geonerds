import { COUNTRIES, DIFFICULTY_MAX_TIER, poolForDifficulty } from "@/data/countries";
import type { Country, Difficulty } from "@/lib/types";

/** Fewer targets than this is not a run (Easy + Oceania held only Australia). */
export const MIN_POOL = 4;

/** Countries to find; a region too small for its difficulty borrows its next-easiest countries. */
export function mapClickPool(difficulty: Difficulty, region: string | undefined, onMap: (country: Country) => boolean): Country[] {
  const playable = (country: Country) => Boolean(country.ccn3) && (!region || country.region === region) && onMap(country);
  let pool = poolForDifficulty(difficulty).filter(playable);
  for (let tier = DIFFICULTY_MAX_TIER[difficulty] + 1; pool.length < MIN_POOL && tier <= DIFFICULTY_MAX_TIER.hard; tier++) {
    pool = COUNTRIES.filter((country) => country.difficulty <= tier && playable(country));
  }
  return pool;
}
