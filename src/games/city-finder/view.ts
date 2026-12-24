import { clamp } from "@/lib/utils";
import type { Bleed } from "./projection";

export interface View { k: number; x: number; y: number }
export interface Size { w: number; h: number }
export interface Box { x: number; y: number; w: number; h: number }

export const HOME: View = { k: 1, x: 0, y: 0 };
/** How far the view may back off beyond the whole country while an answer bar covers part of the map. */
export const MIN_REVEAL_K = 0.72;
/** Pin and city closer together than this on screen are pulled apart by zooming in … */
const CLOSE_PX = 56;
/** … but only so far that the surroundings stay recognisable. */
const CLOSE_K = 2.5;

/** Land drawn beyond the canvas, so the view can move off the country without showing a cut edge. */
export function bleedFor({ w, h }: Size): Bleed {
  const wide = w >= 640;
  return { x: wide && h < 420 ? 470 : Math.round(w * 0.2), top: Math.round(h * 0.1), bottom: wide ? 260 : 40 };
}

/** The larger rectangle that an answer bar in the lower left corner leaves free. */
export function freeBox(size: Size, cover: Size | null | undefined): Box {
  if (!cover) return { x: 0, y: 0, ...size };
  const above: Box = { x: 0, y: 0, w: size.w, h: Math.max(0, size.h - cover.h) };
  const beside: Box = { x: cover.w, y: 0, w: Math.max(0, size.w - cover.w), h: size.h };
  return above.w * above.h >= beside.w * beside.h ? above : beside;
}

/** Smallest move that brings [from, to] into [low, high]; centred when it does not fit. */
function shiftInto(from: number, to: number, low: number, high: number): number {
  if (to - from > high - low) return (low + high - from - to) / 2;
  return from < low ? low - from : to > high ? high - to : 0;
}

/**
 * A view in which all points (map px at zoom 1) are clear of the answer bar.
 * It moves as little as it can, backs off when the points are too far apart and
 * comes closer when they are hard to tell apart. Null when nothing has to move.
 */
export function focusView(points: readonly (readonly [number, number])[], size: Size, cover: Size | null | undefined, current: View, maxK: number): View | null {
  if (!points.length) return null;
  const free = freeBox(size, cover), bleed = bleedFor(size);
  const side = Math.min(46, free.w * 0.16), top = Math.min(58, free.h * 0.24), bottom = Math.min(26, free.h * 0.1);
  const x0 = free.x + side, x1 = free.x + free.w - side, y0 = free.y + top, y1 = free.y + free.h - bottom;
  const xs = points.map((point) => point[0]), ys = points.map((point) => point[1]);
  const west = Math.min(...xs), east = Math.max(...xs), north = Math.min(...ys), south = Math.max(...ys);
  const apart = Math.hypot(east - west, south - north) * current.k;
  const close = points.length > 1 && apart < CLOSE_PX;
  const wanted = close ? Math.min(Math.max(current.k, CLOSE_K), (current.k * CLOSE_PX) / Math.max(apart, 1)) : current.k;
  const fit = Math.min((x1 - x0) / Math.max(1, east - west), (y1 - y0) / Math.max(1, south - north));
  const k = clamp(Math.min(wanted, fit), MIN_REVEAL_K, maxK);
  let x: number, y: number;
  if (Math.abs(k - current.k) < 1e-3) {
    x = current.x + shiftInto(west * k + current.x, east * k + current.x, x0, x1);
    y = current.y + shiftInto(north * k + current.y, south * k + current.y, y0, y1);
  } else {
    x = (x0 + x1) / 2 - (k * (west + east)) / 2;
    y = (y0 + y1) / 2 - (k * (north + south)) / 2;
  }
  // Never show more than what is drawn; what lies under the bar does not count.
  const below = Math.max(bleed.bottom, cover?.h ?? 0), left = Math.max(bleed.x, free.x);
  x = clamp(x, Math.min(size.w - k * (size.w + bleed.x), k * left), k * left);
  y = clamp(y, Math.min(size.h - k * (size.h + below), k * bleed.top), k * bleed.top);
  if (Math.abs(k - current.k) < 1e-3 && Math.abs(x - current.x) < 0.5 && Math.abs(y - current.y) < 0.5) return null;
  return { k, x, y };
}
