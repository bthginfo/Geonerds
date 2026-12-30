import { createSeededRandom } from "@/lib/random";
import { city } from "./landscapes/city";
import { coast } from "./landscapes/coast";
import { desert } from "./landscapes/desert";
import { fjord } from "./landscapes/fjord";
import { ice } from "./landscapes/ice";
import { lake } from "./landscapes/lake";
import { mountains } from "./landscapes/mountains";
import { rainforest } from "./landscapes/rainforest";
import { river } from "./landscapes/river";
import { savannah } from "./landscapes/savannah";
import type { Extra, Landscape, Plan, Sheet } from "./landscapes/kit";
import { css, hoursAt, inLight, mixRgb, rgb, type Hour, type Light } from "./light";
import { makeBrush } from "./paper";

/**
 * A landscape is a stack of paper sheets, each painted by day, in the evening
 * and at night. Every frame only lays them on top of each other: the closer the
 * horizon comes to the front edge, the closer they lie together.
 */

const PLANS: Record<Landscape, Plan> = { fjord, lake, city, coast, river, desert, savannah, rainforest, mountains, ice };
const HOURS: readonly Hour[] = ["day", "evening", "night"];

interface Painted { depth: number; top: number; foot: string | null; water?: string; pictures: Partial<Record<Hour, HTMLCanvasElement>>; paint: (hour: Hour) => HTMLCanvasElement }
export interface Scenery { radius: number; wide: number; sheets: Painted[] }

export interface Ground { land: Landscape; extras: readonly Extra[]; /** Houses and trees fall a little differently for every place. */ seed: string }

/** Plans a landscape. A sheet is painted when it is needed for the first time, or before that by `warm`. */
export function makeScenery({ land: kind, extras, seed }: Ground, { radius, wide, scale, reach }: { radius: number; wide: number; scale: number; /** Most room there can be between horizon and lower edge, in radii. */ reach: number }): Scenery {
  const plan = PLANS[kind]((extra) => extras.includes(extra)), px = radius * scale;
  const paint = (sheet: Sheet, index: number, hour: Hour) => {
    const canvas = document.createElement("canvas"), gap = (plan[index + 1]?.depth ?? 1) - sheet.depth;
    // Closed ground has to reach the next sheet even when they lie furthest apart, with the horizon at the top of the wreath.
    const deep = sheet.foot ? Math.max(sheet.body, gap * reach + 0.15) : sheet.body;
    canvas.width = Math.ceil(wide * 2 * px);
    canvas.height = Math.ceil((sheet.top + deep) * px);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(px, 0, 0, px, wide * px, sheet.top * px);
      sheet.paint(makeBrush(ctx, px, wide, deep, hour, createSeededRandom(`${seed}:${kind}:${index}`)));
      grain(ctx, hour === "day" ? 1 : 0.65);
    }
    return canvas;
  };
  return {
    radius, wide,
    sheets: plan.map((sheet, index) => ({ depth: sheet.depth, top: sheet.top, foot: sheet.foot, water: sheet.water, pictures: {}, paint: (hour) => paint(sheet, index, hour) })),
  };
}

const pictureOf = (sheet: Painted, hour: Hour) => (sheet.pictures[hour] ??= sheet.paint(hour));

/** Paints one sheet that is still missing, so that no frame has to wait for it later. False when there is nothing left to do. */
export function warm({ sheets }: Scenery): boolean {
  for (const hour of HOURS) for (const sheet of sheets) if (!sheet.pictures[hour]) { pictureOf(sheet, hour); return true; }
  return false;
}

/** Browsers on phones keep the memory of a canvas until it is small. */
export function free({ sheets }: Scenery) {
  for (const sheet of sheets) for (const picture of Object.values(sheet.pictures)) picture.width = 0;
}

let paper: HTMLCanvasElement | null = null;
/** The fine fibres of paper, on everything already painted. */
function grain(ctx: CanvasRenderingContext2D, strength: number) {
  if (!paper) {
    const random = createSeededRandom("grain"), size = 96;
    paper = document.createElement("canvas");
    paper.width = paper.height = size;
    const fibres = paper.getContext("2d"), data = fibres?.createImageData(size, size);
    if (!fibres || !data) return;
    for (let index = 0; index < data.data.length; index += 4) {
      const bright = random() > 0.5 ? 255 : 0;
      data.data.set([bright, bright, bright, random() * 11], index);
    }
    fibres.putImageData(data, 0, 0);
  }
  const pattern = ctx.createPattern(paper, "repeat");
  if (!pattern) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = strength;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export interface LandView {
  /** Middle of the picture, horizon and lower edge in pixels. */
  middle: number; horizon: number; bottom: number;
  light: Light;
  /** Where the sun stands in pixels, for its glitter on the water; null when it is down. */
  sun: { x: number; height: number } | null;
  /** Seconds, for the glitter. */
  time: number;
}

/** Draws the land over an empty picture. The sky is slipped in behind it afterwards. */
export function drawScenery(ctx: CanvasRenderingContext2D, scenery: Scenery, view: LandView) {
  const { radius: R, wide, sheets } = scenery, { light, horizon, bottom, middle } = view, room = bottom - horizon;
  const left = middle - wide * R, width = wide * 2 * R, { under, over, share } = hoursAt(light.dark);
  sheets.forEach((sheet, index) => {
    const lower = pictureOf(sheet, under), y = horizon + room * sheet.depth, high = lower.height / (lower.width / width);
    if (sheet.water) {
      const own = rgb(sheet.water), mirror = ctx.createLinearGradient(0, y, 0, y + R * 1.5);
      mirror.addColorStop(0, css(mixRgb(light.low, own, 0.12 + 0.2 * (1 - light.gold) * (1 - light.dark))));
      mirror.addColorStop(0.4, css(mixRgb(light.middle, own, 0.5 * (1 - light.dark))));
      mirror.addColorStop(1, css(mixRgb(light.high, own, 0.75 * (1 - light.dark))));
      ctx.fillStyle = mirror;
      ctx.fillRect(left, y, width, bottom - y + 1);
    }
    if (share < 1) ctx.drawImage(lower, left, y - sheet.top * R, width, high);
    if (share > 0.004) {
      ctx.globalAlpha = share;
      ctx.drawImage(pictureOf(sheet, over), left, y - sheet.top * R, width, high);
      ctx.globalAlpha = 1;
    }
    const end = y - sheet.top * R + high;
    if (sheet.foot && end < bottom + 1) {
      const foot = rgb(sheet.foot);
      ctx.fillStyle = css(mixRgb(inLight(foot, under), inLight(foot, over), share));
      ctx.fillRect(left, end - 1, width, bottom - end + 2);
    }
    if (sheet.water && view.sun) glitter(ctx, view, y, sheets[index + 2] ? horizon + room * sheets[index + 2].depth : bottom, R);
    // Air between the sheets: what is far away takes on the colour of the sky. Close to the front it would not be seen.
    const strength = 0.32 * (1 - sheet.depth) ** 2;
    if (index < sheets.length - 1 && !sheet.water && strength > 0.06) {
      ctx.globalCompositeOperation = "source-atop";
      const haze = ctx.createLinearGradient(0, horizon - R * 0.7, 0, y + R * 0.5);
      haze.addColorStop(0, css(light.middle, strength * 0.5));
      haze.addColorStop(0.6, css(light.low, strength));
      haze.addColorStop(1, css(light.low, 0));
      ctx.fillStyle = haze;
      ctx.fillRect(left, horizon - R * 1.2, width, y + R * 0.5 - horizon + R * 1.2);
      ctx.globalCompositeOperation = "source-over";
    }
  });
  // The low sun gilds only what is near it.
  if (light.gold > 0.06) {
    ctx.globalCompositeOperation = "source-atop";
    const x = view.sun?.x ?? middle, warm = ctx.createRadialGradient(x, horizon, R * 0.1, x, horizon, R * 1.9);
    warm.addColorStop(0, css(light.sun, 0.32 * light.gold));
    warm.addColorStop(0.5, css(light.sun, 0.13 * light.gold));
    warm.addColorStop(1, css(light.sun, 0));
    ctx.fillStyle = warm;
    ctx.fillRect(left, horizon - R * 1.2, width, bottom - horizon + R * 1.2);
    ctx.globalCompositeOperation = "source-over";
  }
}

/** Short strokes of light on the water below the sun, calmer and wider towards the front. */
function glitter(ctx: CanvasRenderingContext2D, { sun, light, time }: LandView, from: number, to: number, R: number) {
  if (!sun || sun.height < -0.2) return;
  const strength = Math.min(1, (sun.height + 0.2) * 4) * (1 - Math.min(0.75, sun.height * 0.6));
  ctx.fillStyle = css(mixRgb(light.shine, [255, 255, 255], 0.35), 0.75 * strength);
  const rows = 16;
  for (let row = 0; row < rows; row++) {
    const t = (row + 0.4) / rows, y = from + (to - from) * t * t + R * 0.012, sway = Math.sin(time * 1.7 + row * 2.1) * 0.5 + 0.5;
    const half = R * (0.05 + t * 0.13) * (0.45 + 0.55 * sway), x = sun.x + Math.sin(row * 5.3 + time * 0.6) * R * 0.05 * (0.4 + t), h = Math.max(1, R * (0.006 + t * 0.012));
    ctx.beginPath();
    ctx.ellipse(x, y, half, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
