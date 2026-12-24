import type { Country, Difficulty } from "@/lib/types";
import { capitalLabel } from "@/games/aliases";
import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom, seededShuffle } from "@/lib/random";

export interface AtlasMatchCard {
  id: string;
  country: Country;
  face: "flag" | "label";
}

export interface AtlasMatchBoard {
  id: string;
  countries: Country[];
  cards: AtlasMatchCard[];
}

/** The most pairs on one board. A default run on hard is a single board of twenty cards. */
export const ATLAS_BOARD_PAIRS: Record<Difficulty, number> = { easy: 4, medium: 6, hard: 10 };

/**
 * Boards grow towards the end of a run, and none is a leftover of one or two pairs.
 * Seven pairs would leave holes in the grid, so they are avoided too.
 */
export function boardSizes(pairs: number, size: number): number[] {
  const count = Math.ceil(pairs / size);
  if (count < 1) return [];
  const sizes = Array.from({ length: count }, () => size);
  sizes[0] = pairs - size * (count - 1);
  for (let next = 1; next < count; next++) while (sizes[0] < 3 && sizes[next] > 3) { sizes[0]++; sizes[next]--; }
  const odd = sizes.indexOf(7);
  if (odd > 0) { sizes[0]++; sizes[odd]--; }
  if (sizes[0] === 7) sizes.splice(0, 1, 3, 4);
  return sizes.sort((a, b) => a - b);
}

/** Different representations, never two duplicate flags or an ambiguous capital. */
export function buildAtlasMatchBoards(
  countries: readonly Country[],
  difficulty: Difficulty,
  count: number,
  seed: string,
  recent?: Recent,
  /** Practising mistakes: these countries, with a few others so that there is something to remember. */
  only?: ReadonlySet<string>,
): AtlasMatchBoard[] {
  const seenCountries = new Set<string>();
  const seenEnglish = new Set<string>();
  const seenGerman = new Set<string>();
  const eligible = seededShuffle(countries, `${seed}:atlas-pool`).filter((country) => {
    if (!country.cca3 || !country.flag || seenCountries.has(country.cca3)) return false;
    if (difficulty !== "easy" && !country.capital?.trim()) return false;
    const en = difficulty === "easy" ? country.name.en : capitalLabel(country, "en");
    const de = difficulty === "easy" ? country.name.de : capitalLabel(country, "de");
    if (!en.trim() || !de.trim() || seenEnglish.has(en.toLocaleLowerCase("en")) || seenGerman.has(de.toLocaleLowerCase("de"))) return false;
    seenCountries.add(country.cca3);
    seenEnglish.add(en.toLocaleLowerCase("en"));
    seenGerman.add(de.toLocaleLowerCase("de"));
    return true;
  });
  const limit = count === 0 ? eligible.length : Number.isFinite(count) ? Math.max(0, Math.min(eligible.length, Math.floor(count))) : 0;
  const missed = only ? eligible.filter((country) => only.has(country.cca3)) : [];
  const selected = only
    ? [...missed, ...eligible.filter((country) => !only.has(country.cca3)).slice(0, Math.max(0, 4 - missed.length))]
    : pickFresh(eligible, (country) => country.cca3, limit, createSeededRandom(`${seed}:atlas-pick`), recent);
  const boards: AtlasMatchBoard[] = [];
  let offset = 0;
  for (const size of boardSizes(selected.length, ATLAS_BOARD_PAIRS[difficulty])) {
    const group = selected.slice(offset, offset + size);
    offset += size;
    const id = `atlas-${boards.length}`;
    boards.push({
      id,
      countries: group,
      cards: seededShuffle(group.flatMap((country) => [
        { id: `${country.cca3}:flag`, country, face: "flag" as const },
        { id: `${country.cca3}:label`, country, face: "label" as const },
      ]), `${seed}:${id}:cards`),
    });
  }
  return boards;
}

export function isAtlasMatch(first: AtlasMatchCard, second: AtlasMatchCard): boolean {
  return first.id !== second.id && first.face !== second.face && first.country.cca3 === second.country.cca3;
}

/** Mistakes reduce the reward, but never prevent completing a country pair. */
export function atlasMatchPoints(mistakes: number): number {
  const safeMistakes = Number.isFinite(mistakes) ? Math.max(0, Math.floor(mistakes)) : 0;
  return Math.max(200, 1000 - safeMistakes * 125);
}
