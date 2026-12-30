import type { Difficulty } from "@/lib/types";
import { EASY_GHOSTS } from "./ghosts-easy";
import { HARD_GHOSTS } from "./ghosts-hard";
import { MEDIUM_GHOSTS } from "./ghosts-medium";
import type { RegionId } from "./regions";

/** The vanished countries. Sources are listed in the notes to this game; every fact was found in at least two of them. */

/** Outlines kept in parts.json: countries that are part of a larger one today. */
export type PartId = "gdr" | "frg" | "tanganyika" | "zanzibar" | "malaya" | "newfoundland";

export interface Words {
  /** The name on its own. */
  name: string;
  /** The name as it follows "I was", where that differs. */
  as?: string;
  /** When it existed or bore this name, as a short sentence without its full stop. */
  years: string;
  /** Asks something else than usual. */
  ask?: string;
  /** What became of it. */
  story: string;
}

export interface GhostEntry {
  id: string;
  region: RegionId;
  /** The countries to find. */
  today: readonly string[];
  /** These belonged to it as well: a tap on them costs nothing and is not needed. */
  also?: readonly string[];
  /** What is asked: the name of today, the country around it, or where its capital was. */
  ask: "name" | "place" | "capital";
  /** Drawn from outlines of their own. Two of them are two ghosts that became one country. */
  parts?: readonly PartId[];
  /** Speaks as "we". */
  we?: true;
  /** Always a bed sheet: the islands are too small for an outline. */
  sheet?: true;
  /** One of the big ones at the end of a run. */
  boss?: true;
  /** The place the story is about. */
  spot?: { at: readonly [number, number]; en: string; de: string };
  en: Words;
  de: Words;
}

export interface Ghost extends GhostEntry { level: Difficulty }

export const GHOSTS: readonly Ghost[] = [
  ...EASY_GHOSTS.map((ghost) => ({ ...ghost, level: "easy" as const })),
  ...MEDIUM_GHOSTS.map((ghost) => ({ ...ghost, level: "medium" as const })),
  ...HARD_GHOSTS.map((ghost) => ({ ...ghost, level: "hard" as const })),
];

/** The years as a sentence. "50 v. Chr." already ends with its full stop. */
export const periodOf = ({ years }: Pick<Words, "years">) => (years.endsWith(".") ? years : `${years}.`);

/** Names the question for the result list, for practice and for the map of the run. */
export const keyOf = (ghost: Ghost) => `${ghost.id} ${ghost.today.join(" ")}`;
