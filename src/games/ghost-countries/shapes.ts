import type { World } from "@/games/jigsaw/region";
import type { Ghost } from "./ghosts";
import { ghostShape, polygonsOf, type GhostShape, type Part } from "./outline";
import OUTLINES from "./parts.json";
import { featureOf, projector } from "./plane";
import type { Region } from "./regions";

/** The bodies of a ghost: the countries of today joined together, or the outline of a part of one. */

function countryPart(world: World, code: string): Part | null {
  const feature = featureOf(world, code);
  return feature ? { code, polygons: polygonsOf(feature) } : null;
}

/** Two for ghosts that became one country, none for islands too small to show, otherwise one. */
export function shapesFor(ghost: Ghost, world: World, region: Region): GhostShape[] {
  if (ghost.sheet) return [];
  const project = projector(region);
  if (ghost.parts) return ghost.parts.map((id) => ghostShape([{ code: ghost.today[0], polygons: OUTLINES[id].map((ring) => [ring]) }], project));
  const parts = [...ghost.today, ...(ghost.also ?? [])].map((code) => countryPart(world, code)).filter((part) => part !== null);
  return parts.length ? [ghostShape(parts, project)] : [];
}
