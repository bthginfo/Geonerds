import type { Spot } from "@/games/jigsaw/region";
import type { Land } from "./plane";

/** Directions on the map: for hints in words and for walking from country to country with the arrow keys. */

export const WINDS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export type Wind = (typeof WINDS)[number];

export function windTo([ax, ay]: Spot, [bx, by]: Spot): Wind {
  const turn = Math.atan2(bx - ax, ay - by) / (Math.PI / 4);
  return WINDS[(Math.round(turn) + 8) % 8];
}

/** The part of the region a country lies in; null in the middle. */
export function partOf([x, y]: Spot, { wide, tall }: { wide: number; tall: number }): Wind | null {
  return Math.hypot(x / wide, y / tall) < 0.13 ? null : windTo([0, 0], [x / wide, y / tall]);
}

const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } satisfies Record<string, Spot>;
export type Arrow = keyof typeof ARROWS;
export const isArrow = (key: string): key is Arrow => key in ARROWS;

/** The next country for an arrow key: near and rather straight ahead, in the quarter of the compass the key points to. */
function stepTo(lands: readonly Land[], from: Land, key: Arrow, spread = 1): Land | null {
  const way = ARROWS[key];
  let best: Land | null = null, least = Infinity;
  for (const land of lands) {
    if (land === from) continue;
    const dx = land.at[0] - from.at[0], dy = land.at[1] - from.at[1], ahead = dx * way[0] + dy * way[1], aside = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
    if (ahead <= 0 || aside > ahead * spread) continue;
    const cost = ahead + aside * 1.4;
    if (cost < least) { least = cost; best = land; }
  }
  // Better one off to the side than a key that does nothing.
  return best ?? (spread < 2 ? stepTo(lands, from, key, 2.2) : null);
}

type Steps = Record<Arrow, Land | null>;

/** Everything the arrow keys lead to from one country. */
export function reachOf(paths: ReadonlyMap<Land, Steps>, start: Land): Set<Land> {
  const met = new Set([start]);
  for (const land of met) for (const next of Object.values(paths.get(land)!)) if (next) met.add(next);
  return met;
}

const farOn = (from: Land, to: Land, key: Arrow) => (to.at[0] - from.at[0]) * ARROWS[key][0] + (to.at[1] - from.at[1]) * ARROWS[key][1];

/** Where the arrow keys lead from every country. One that no other leads to is fitted in, so that all of them can be reached from anywhere. */
export function pathsThrough(lands: readonly Land[]): ReadonlyMap<Land, Steps> {
  const paths = new Map(lands.map((land): [Land, Steps] => [land, { ArrowUp: stepTo(lands, land, "ArrowUp"), ArrowDown: stepTo(lands, land, "ArrowDown"), ArrowLeft: stepTo(lands, land, "ArrowLeft"), ArrowRight: stepTo(lands, land, "ArrowRight") }]));
  for (const start of lands) for (let met = reachOf(paths, start); met.size < lands.length; met = reachOf(paths, start)) {
    let best: { from: Land; to: Land; key: Arrow } | null = null, least = Infinity;
    for (const from of met) for (const to of lands) {
      if (met.has(to)) continue;
      const dx = to.at[0] - from.at[0], dy = to.at[1] - from.at[1], key: Arrow = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : dy > 0 ? "ArrowDown" : "ArrowUp";
      const old = paths.get(from)![key], cost = Math.hypot(dx, dy) * (!old || farOn(from, old, key) > farOn(from, to, key) ? 1 : 3);
      if (cost < least) { least = cost; best = { from, to, key }; }
    }
    if (!best) break;
    const { from, to, key } = best, old = paths.get(from)![key];
    paths.get(from)![key] = to;
    if (old) paths.get(to)![key] = old;
  }
  return paths;
}
