import type { Box } from "@/games/jigsaw/region";
import { around } from "./boxes";
import { fit, reveal, type Rect, type Size, type View } from "./camera";
import type { Land } from "./plane";
import type { Region } from "./regions";

/** Divides the screen between the map, the ghost, its words and the answer. */

export interface Layout {
  /** Words and ghost above the map, or in a column to its right. */
  place: "above" | "beside";
  /** The part of the map that nothing covers. */
  map: Rect;
  words: Rect;
  /** Where the ghost waits. On easy it floats over the map instead. */
  nest: Rect | null;
  /** Hints open here, at the lower edge of the box. */
  hint: Rect;
  /** The answer opens over the lower edge, in the lower left corner or in the column. */
  dock: "bottom" | "corner" | "column";
  /** A phone held sideways or a very flat window. */
  low: boolean;
}

const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));
export const CORNER_DOCK = 432;
/** The two zoom buttons with the gap around them, in the lower right corner of the map. */
export const BUTTONS = { w: 64, h: 110 };
export const buttonsOf = ({ map }: Pick<Layout, "map">): Rect => ({ x: map.x + map.w - BUTTONS.w + 8, y: map.y + map.h - BUTTONS.h + 8, w: BUTTONS.w - 8, h: BUTTONS.h - 8 });
/** Where the source of the map is named, in its lower left corner. */
export const creditOf = ({ map }: Pick<Layout, "map">): Rect => ({ x: map.x + 8, y: map.y + map.h - 26, w: 118, h: 20 });
/** A hint of two lines, and the credit line of the map below it. */
const HINT = 56, CREDIT = 36;

/** At the lower edge of the map, clear of the zoom buttons. */
const overMap = ({ x, y, w, h }: Rect): Rect => ({ x: x + 12, y: y + h - CREDIT - HINT, w: w - BUTTONS.w - 16, h: HINT });

/** `top` is the height of the game bar, `free` says that the ghost floats over the map. */
export function layoutFor({ width, height }: Size, top: number, free: boolean): Layout {
  const rest = Math.max(1, height - top), low = height < 500 && width >= 560;
  if (low || (!free && width >= 900 && width > height * 1.1)) {
    const column = Math.round(low ? between(272, width * 0.4, 348) : between(340, width * 0.32, 470)), pad = low ? 14 : 28;
    const words: Rect = { x: width - column + pad / 2, y: top + (low ? 10 : between(16, rest * 0.06, 56)), w: column - pad * 1.5, h: low ? 98 : 168 };
    const floor = low ? 8 : 36, start = words.y + words.h, map: Rect = { x: 0, y: top, w: width - column, h: rest };
    return {
      place: "beside", low, dock: "column", words, map,
      nest: free ? null : { x: words.x, y: start, w: words.w, h: Math.max(80, height - floor - start) },
      hint: free ? { x: words.x, y: height - 14 - HINT, w: words.w, h: HINT } : overMap(map),
    };
  }
  const head = Math.round(free ? between(100, rest * 0.15, 124) : between(144, rest * 0.22, 216));
  const map: Rect = { x: 0, y: top + head, w: width, h: rest - head }, dock = width >= 900 ? "corner" as const : "bottom" as const;
  const hint = overMap(map);
  if (free) return { place: "above", low, dock, map, hint, nest: null, words: { x: 16, y: top + 8, w: width - 32, h: head - 8 } };
  // On a wide window words and ghost stay together in the middle.
  const whole = Math.min(width, 760), left = (width - whole) / 2, nest: Rect = { x: left + 6, y: top + 6, w: Math.min(head * 1.02, whole * 0.36), h: head - 8 };
  const start = nest.x + nest.w + 8;
  return { place: "above", low, dock, map, hint, nest, words: { x: start, y: nest.y, w: left + whole - 14 - start, h: nest.h } };
}

/** What the open answer leaves of the map. */
export function clearOf(layout: Layout, dockHeight: number): Rect {
  const { map, dock } = layout;
  if (dock === "column") return map;
  if (dock === "corner" && map.w >= CORNER_DOCK * 2) return { x: map.x + CORNER_DOCK + 24, y: map.y, w: map.w - CORNER_DOCK - 24, h: map.h };
  return { ...map, h: Math.max(90, map.h - dockHeight) };
}

export const shrink = ({ x, y, w, h }: Rect, by: number, below = by): Rect => ({ x: x + by, y: y + below, w: Math.max(1, w - 2 * by), h: Math.max(1, h - 2 * below) });
export const frameOf = ({ wide, tall }: Region): Box => [[-wide / 2, -tall / 2], [wide / 2, tall / 2]];

/** Over so many pixels the map fades into the sky, and in this part of them it can hardly be seen. */
export const FADE = 46;
const DIM = 30;
const belowSky = (part: Rect, { place }: Layout): Rect => (place === "above" ? { ...part, y: part.y + DIM, h: Math.max(1, part.h - DIM) } : { ...part, w: part.w - DIM });

const fitsInto = (view: View, [[x0, y0], [x1, y1]]: Box, { w, h }: Rect) => (x1 - x0) * view.k <= w && (y1 - y0) * view.k <= h;

/** How far the view may come closer than the whole region, to use a high or wide window better. */
const CLOSER = 1.3;

/** The view a round begins with. It is pushed aside only as far as the countries in play need it. */
export function startView(region: Region, homes: readonly Land[], layout: Layout, size: Size): View {
  const { map } = layout, whole = fit(frameOf(region), map, size), k = Math.min(whole.k * CLOSER, Math.max(map.w / region.wide, map.h / region.tall));
  // Same middle of the free part as before, only larger.
  const view = k <= whole.k ? whole : { k, cx: -(map.x + map.w / 2 - size.width / 2) / k, cy: -(map.y + map.h / 2 - size.height / 2) / k };
  const free = shrink(belowSky(map, layout), Math.min(24, map.w * 0.06, map.h * 0.06)), all = around(homes, 0.8, true);
  return reveal(view, fitsInto(view, all, free) ? all : around(homes, 0.8), free, size);
}

/** Moves countries well into the part of the map that the answer leaves free, so that names have room beside them. Larger ones get a narrow edge. */
export function answerView(view: View, box: Box, layout: Layout, dockHeight: number, size: Size): View {
  const free = clearOf(layout, dockHeight), clear = belowSky(free, layout), edge = Math.min(30, free.w * 0.09, free.h * 0.12);
  const parts = [shrink(clear, free.w * 0.2, edge * 0.6), shrink(clear, edge, edge * 0.6), shrink(free, edge)];
  return reveal(view, box, parts.find((part) => fitsInto(view, box, part)) ?? parts[2], size);
}
