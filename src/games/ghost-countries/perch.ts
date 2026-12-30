import { insideRings, type Spot } from "@/games/jigsaw/region";
import { toScreen, type Size, type View } from "./camera";
import { BUTTONS, type Layout } from "./layout";
import type { GhostShape } from "./outline";
import type { Land } from "./plane";

/**
 * On easy the ghost floats over the map, close to its home. This finds the place
 * around it where it hides as little of the country as possible and nothing hides the ghost.
 */

const WAYS = 16, NEARNESS = [0.62, 0.85, 1.1];
/** Points in the box of a ghost that a rounded body fills, when it has no outline. */
const ROUND: Spot[] = [];
for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) <= 3.3) ROUND.push([i / 6, j / 6]);

/** Points spread over a body, its far islands included, measured from its middle. */
export function pointsOn(shape: GhostShape | null, w: number, h: number): Spot[] {
  if (!shape) return ROUND.map(([x, y]) => [x * w, y * h]);
  const { rings, width, height } = shape, points: Spot[] = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const at: Spot = [(i / 8) * width, (j / 8) * height]; if (insideRings(rings, at)) points.push(at); }
  for (const ring of rings) ring.forEach((at, i) => { if (i % 24 === 0) points.push(at); });
  return points.map(([x, y]) => [(x / width) * w, (y / height) * h]);
}

/** `body` are points on the ghost around its middle, `w` and `h` its size on the screen. Returns the middle of the ghost there. */
export function perchFor(homes: readonly Land[], body: readonly Spot[], w: number, h: number, view: View, size: Size, { map: into, hint }: Pick<Layout, "map" | "hint">): Spot {
  const boxes = homes.map((land) => { const [ax, ay] = toScreen(view, size, land.main[0]), [bx, by] = toScreen(view, size, land.main[1]); return [ax, ay, bx, by]; });
  const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1])), x1 = Math.max(...boxes.map((b) => b[2])), y1 = Math.max(...boxes.map((b) => b[3]));
  const middle: Spot = [(x0 + x1) / 2, (y0 + y1) / 2];
  // A coarse picture of the homes is enough, and a fine one would cost a phone a noticeable pause.
  const coarse = homes.map((land) => land.rings.map((ring) => { const gap = Math.max(1, Math.floor(ring.length / 90)); return ring.filter((_, i) => i % gap === 0); }));
  const covered = (x: number, y: number) => {
    const at: Spot = [(x - size.width / 2) / view.k + view.cx, (y - size.height / 2) / view.k + view.cy];
    return homes.some((land, i) => at[0] >= land.main[0][0] && at[0] <= land.main[1][0] && at[1] >= land.main[0][1] && at[1] <= land.main[1][1] && insideRings(coarse[i], at));
  };
  // No part of it hangs out of the picture, not even an island far away from the rest.
  const within = (at: number, length: number, start: number, whole: number, end: number) => (length + 6 + end > whole ? start + whole / 2 : Math.min(start + whole - end - length / 2, Math.max(start + 6 + length / 2, at)));
  let best: Spot = middle, least = Infinity;
  for (const near of NEARNESS) for (let i = 0; i < WAYS; i++) {
    const angle = (i / WAYS) * Math.PI * 2;
    const x = within(middle[0] + Math.cos(angle) * near * (w + x1 - x0) * 0.5, w, into.x, into.w, 6), y = within(middle[1] + Math.sin(angle) * near * (h + y1 - y0) * 0.5, h, into.y, into.h, 14);
    let over = 0, out = 0, low = 0;
    for (const [bx, by] of body) {
      const px = x + bx, py = y + by;
      if (into.x + into.w - px < BUTTONS.w && into.y + into.h - py < BUTTONS.h) { out++; continue; }
      if (py > hint.y && px > hint.x && px < hint.x + hint.w) low++;
      if (covered(px, py)) over++;
    }
    // How much of the home it would hide counts more than how much of itself lies over it.
    const hides = over / body.length * Math.max(1, Math.min(3, (w * h) / Math.max(1, (x1 - x0) * (y1 - y0))));
    const cost = hides * 3.4 + (out / body.length) * 7 + (low / body.length) * 2.2 + near * 0.35 + (Math.sin(angle) > 0.3 ? 0.12 : 0);
    if (cost < least) { least = cost; best = [x, y]; }
  }
  return best;
}
