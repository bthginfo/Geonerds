import type { Box, Spot } from "@/games/jigsaw/region";
import type { Rect } from "./camera";
import type { Land } from "./plane";

/** Boxes around countries, on the plane and on the screen. */

export const contains = ({ x, y, w, h }: Rect, [px, py]: Spot) => px >= x && px <= x + w && py >= y && py <= y + h;

export const grown = ([[x0, y0], [x1, y1]]: Box, [x, y]: Spot): Box => [[Math.min(x0, x), Math.min(y0, y)], [Math.max(x1, x), Math.max(y1, y)]];

/** Around the open ground in the middle of countries (`room` of it), or around the whole of them. */
export function around(lands: readonly Land[], room: number, whole = false): Box {
  const points = lands.flatMap(({ at: [x, y], room: r, main }): Spot[] => [[x - r * room, y - r * room], [x + r * room, y + r * room], ...(whole ? main : [])]);
  return points.length ? points.reduce(grown, [[Infinity, Infinity], [-Infinity, -Infinity]]) : [[-1, -1], [1, 1]];
}
