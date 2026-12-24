import type { Box } from "./view";

export interface LabelWish {
  key: string;
  /** The dot the name belongs to. */
  x: number;
  y: number;
  /** Size of the written name. */
  w: number;
  h: number;
  /** Radius of the dot plus some air. */
  gap: number;
}

type Side = "right" | "left" | "above" | "below";

const boxAt = (wish: LabelWish, side: Side): Box => ({
  w: wish.w,
  h: wish.h,
  x: side === "right" ? wish.x + wish.gap : side === "left" ? wish.x - wish.gap - wish.w : wish.x - wish.w / 2,
  y: side === "above" ? wish.y - wish.gap - wish.h : side === "below" ? wish.y + wish.gap : wish.y - wish.h / 2,
});

export function overlap(a: Box, b: Box, air = 0): boolean {
  return a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air;
}

const inside = (box: Box, bounds: Box) => box.x >= bounds.x && box.y >= bounds.y && box.x + box.w <= bounds.x + bounds.w && box.y + box.h <= bounds.y + bounds.h;

/** A line as a row of small boxes, for names that should keep off it. */
export function alongLine([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]): Box[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 6));
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: x1 + ((x2 - x1) * i) / steps - 2, y: y1 + ((y2 - y1) * i) / steps - 2, w: 4, h: 4 }));
}

/**
 * Names next to their dots, the most important first. A name that would cover
 * another name, a dot or something already on the map is left out, so a full
 * page stays readable; zooming in makes room for the rest. `lines` are avoided
 * where another side of the dot is free.
 */
export function placeLabels(wishes: readonly LabelWish[], bounds: Box, taken: readonly Box[] = [], lines: readonly Box[] = []): Map<string, Box> {
  const dots = wishes.map((wish) => ({ x: wish.x - wish.gap + 2, y: wish.y - wish.gap + 2, w: 2 * wish.gap - 4, h: 2 * wish.gap - 4 }));
  const used = [...taken];
  const placed = new Map<string, Box>();
  wishes.forEach((wish, own) => {
    const free = (["right", "left", "above", "below"] as const).map((side) => boxAt(wish, side))
      .filter((spot) => inside(spot, bounds) && !used.some((other) => overlap(spot, other, 2)) && !dots.some((dot, index) => index !== own && overlap(spot, dot)));
    const box = free.find((spot) => !lines.some((piece) => overlap(spot, piece))) ?? free[0];
    if (!box) return;
    placed.set(wish.key, box);
    used.push(box);
  });
  return placed;
}

/** The sign of the place that was asked for always shows: at the freest side of its dot, inside the map, off the line if possible. */
export function placeSign(wish: LabelWish, bounds: Box, taken: readonly Box[], line: readonly Box[] = []): Box {
  const kept = (box: Box): Box => ({
    ...box,
    x: Math.max(bounds.x, Math.min(box.x, bounds.x + bounds.w - box.w)),
    y: Math.max(bounds.y, Math.min(box.y, bounds.y + bounds.h - box.h)),
  });
  const dot: Box = { x: wish.x - wish.gap + 3, y: wish.y - wish.gap + 3, w: 2 * wish.gap - 6, h: 2 * wish.gap - 6 };
  // Near an edge the sign moves along it, as long as it does not cover its own dot.
  const spots = (["above", "right", "left", "below"] as const).map((side) => kept(boxAt(wish, side))).filter((spot) => !overlap(spot, dot));
  const free = spots.filter((spot) => !taken.some((other) => overlap(spot, other, 2)));
  return free.find((spot) => !line.some((piece) => overlap(spot, piece))) ?? free[0] ?? spots[0] ?? kept(boxAt(wish, "above"));
}
