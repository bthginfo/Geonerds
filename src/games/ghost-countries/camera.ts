import type { Box, Spot } from "@/games/jigsaw/region";

/** What the map shows: `k` pixels per kilometre, with the plane point (cx, cy) in the middle of the picture. */
export interface View { k: number; cx: number; cy: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Size { width: number; height: number }

export const MAX_ZOOM = 9;

export const toScreen = (view: View, { width, height }: Size, [x, y]: Spot): Spot => [width / 2 + (x - view.cx) * view.k, height / 2 + (y - view.cy) * view.k];
export const fromScreen = (view: View, { width, height }: Size, [x, y]: Spot): Spot => [(x - width / 2) / view.k + view.cx, (y - height / 2) / view.k + view.cy];

/** Shows a box of the plane in the middle of a free part of the picture, as large as possible. */
export function fit([[x0, y0], [x1, y1]]: Box, into: Rect, size: Size, most = Infinity): View {
  const k = Math.min(most, into.w / Math.max(1, x1 - x0), into.h / Math.max(1, y1 - y0));
  return { k, cx: (x0 + x1) / 2 - (into.x + into.w / 2 - size.width / 2) / k, cy: (y0 + y1) / 2 - (into.y + into.h / 2 - size.height / 2) / k };
}

/** Zooms so that the plane point under `at` stays under it. */
export function zoomAt(view: View, factor: number, at: Spot, size: Size, base: View): View {
  const k = Math.min(base.k * MAX_ZOOM, Math.max(base.k, view.k * factor)), [px, py] = fromScreen(view, size, at);
  return { k, cx: px - (at[0] - size.width / 2) / k, cy: py - (at[1] - size.height / 2) / k };
}

/** Keeps the region in sight: its edge never comes further in than the edge of the free part of the picture. */
export function hold(view: View, region: Box, into: Rect, size: Size, base: View): View {
  const [[x0, y0], [x1, y1]] = region;
  const axis = (at: number, low: number, high: number, start: number, length: number, whole: number, rest: number) => {
    // Middle of the picture in plane units when the lower or upper edge of the region touches the free part.
    const first = low - (start - whole / 2) / view.k, last = high - (start + length - whole / 2) / view.k;
    return first <= last ? Math.min(last, Math.max(first, at)) : rest;
  };
  const middle = (low: number, high: number, start: number, length: number, whole: number) => (low + high) / 2 - (start + length / 2 - whole / 2) / view.k;
  const still = view.k <= base.k * 1.001;
  return {
    k: view.k,
    cx: still ? base.cx : axis(view.cx, x0, x1, into.x, into.w, size.width, middle(x0, x1, into.x, into.w, size.width)),
    cy: still ? base.cy : axis(view.cy, y0, y1, into.y, into.h, size.height, middle(y0, y1, into.y, into.h, size.height)),
  };
}

/** The smallest move that brings a box into a free part of the picture; zooms out only when it does not fit. */
export function reveal(view: View, box: Box, into: Rect, size: Size): View {
  const tall = (box[1][1] - box[0][1]) * view.k, wide = (box[1][0] - box[0][0]) * view.k;
  if (wide > into.w || tall > into.h) return fit(box, into, size);
  const [ax, ay] = toScreen(view, size, box[0]), [bx, by] = toScreen(view, size, box[1]);
  const dx = ax < into.x ? into.x - ax : bx > into.x + into.w ? into.x + into.w - bx : 0;
  const dy = ay < into.y ? into.y - ay : by > into.y + into.h ? into.y + into.h - by : 0;
  return { k: view.k, cx: view.cx - dx / view.k, cy: view.cy - dy / view.k };
}

/** One step of a soft move; `rate` is how much of the way is done per second (as a power). */
export function ease(from: View, to: View, dt: number, rate = 7): View {
  const t = 1 - Math.exp(-rate * dt), k = from.k * (to.k / from.k) ** t;
  const near = Math.abs(to.k / k - 1) < 0.002 && Math.hypot(to.cx - from.cx, to.cy - from.cy) * k < 0.3;
  return near ? to : { k, cx: from.cx + (to.cx - from.cx) * t, cy: from.cy + (to.cy - from.cy) * t };
}
