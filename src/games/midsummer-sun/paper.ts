import { css, inLight, mixRgb, rgb, type Hour, type Rgb } from "./light";

/**
 * Cut paper: flat shapes in layers, lit from the upper left. Everything that
 * stands up is folded along its middle, bright on the left and dark on the
 * right. One unit is the radius of the wreath; y points down.
 */

export type Point = readonly [number, number];

export interface Brush {
  ctx: CanvasRenderingContext2D;
  /** Pixels per unit. */
  px: number;
  /** The same picture is painted by day, in the evening and at night. */
  night: boolean;
  /** Windows and fires shine, from the evening on. */
  lamps: boolean;
  /** Half the visible width in units. */
  wide: number;
  /** How far this sheet reaches below its ground line. */
  deep: number;
  random: () => number;
  /** A colour in the light of this painting, optionally mixed with a second one. */
  c: (hex: string, other?: string, share?: number) => string;
}

const WHITE = rgb("#ffffff"), INK = rgb("#1b2350");
export const lighter = (hex: string, share: number): string => toHex(mixRgb(rgb(hex), WHITE, share));
export const darker = (hex: string, share: number): string => toHex(mixRgb(rgb(hex), INK, share));
const toHex = (color: Rgb) => `#${color.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

export function makeBrush(ctx: CanvasRenderingContext2D, px: number, wide: number, deep: number, hour: Hour, random: () => number): Brush {
  const known = new Map<string, string>();
  return {
    ctx, px, night: hour === "night", lamps: hour !== "day", wide, deep, random,
    c: (hex, other, share = 0) => {
      const key = other ? `${hex}${other}${share}` : hex, old = known.get(key);
      if (old) return old;
      const day = other ? mixRgb(rgb(hex), rgb(other), share) : rgb(hex), color = css(inLight(day, hour));
      known.set(key, color);
      return color;
    },
  };
}

export const between = (b: Brush, from: number, to: number) => from + b.random() * (to - from);
export const pick = <T,>(b: Brush, list: readonly T[]): T => list[Math.floor(b.random() * list.length)];

/** The next shapes cast a soft shadow to the lower right on what lies behind. */
export function lift(b: Brush, size = 0.05, strength = 0.28) {
  b.ctx.shadowColor = `rgba(18,24,72,${strength})`;
  b.ctx.shadowBlur = size * b.px * 1.6;
  b.ctx.shadowOffsetX = size * b.px * 0.45;
  b.ctx.shadowOffsetY = size * b.px * 0.3;
}
export function flat(b: Brush) {
  b.ctx.shadowColor = "transparent";
  b.ctx.shadowBlur = b.ctx.shadowOffsetX = b.ctx.shadowOffsetY = 0;
}

/** A closed shape through points, with straight edges. */
export function shape(b: Brush, points: readonly Point[], color: string) {
  b.ctx.beginPath();
  points.forEach(([x, y], index) => (index ? b.ctx.lineTo(x, y) : b.ctx.moveTo(x, y)));
  b.ctx.closePath();
  b.ctx.fillStyle = color;
  b.ctx.fill();
}

/** Traces a soft line through points, starting at the first. */
export function trace(ctx: CanvasRenderingContext2D, points: readonly Point[]) {
  for (let index = 1; index < points.length - 1; index++) {
    const [x, y] = points[index], [nx, ny] = points[index + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  const [x, y] = points[points.length - 1];
  ctx.lineTo(x, y);
}

/** A sheet of ground: its upper edge through the points, filled down to `to`, or as far as the sheet goes. */
export function sheet(b: Brush, points: readonly Point[], colors: readonly [string, string], { soft = true, shadow = 0.07, edge = 0.4, to = b.deep } = {}) {
  const { ctx } = b, deep = to, top = Math.min(...points.map(([, y]) => y));
  const draw = () => {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    if (soft) trace(ctx, points);
    else for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  };
  draw();
  ctx.lineTo(points[points.length - 1][0], deep);
  ctx.lineTo(points[0][0], deep);
  ctx.closePath();
  const fade = ctx.createLinearGradient(0, top, 0, Math.min(deep, top + 1.3));
  fade.addColorStop(0, b.c(colors[0]));
  fade.addColorStop(1, b.c(colors[1]));
  ctx.fillStyle = fade;
  if (shadow) lift(b, shadow);
  ctx.fill();
  flat(b);
  if (!edge) return;
  // The cut edge of the paper catches the light, golden in the evening.
  ctx.save();
  draw();
  ctx.lineTo(points[points.length - 1][0], deep);
  ctx.lineTo(points[0][0], deep);
  ctx.closePath();
  ctx.clip();
  draw();
  ctx.strokeStyle = b.night ? `rgba(255,255,255,${edge * 0.35})` : b.lamps ? `rgba(255,206,160,${edge * 0.9})` : `rgba(255,255,255,${edge})`;
  ctx.lineWidth = 3 / b.px;
  ctx.stroke();
  ctx.restore();
}

export function rect(b: Brush, x: number, y: number, w: number, h: number, color: string) {
  b.ctx.fillStyle = color;
  b.ctx.fillRect(x, y, w, h);
}

/** A window: glass by day, lamp light when it gets dark. */
export function pane(b: Brush, x: number, y: number, w: number, h: number, lit = true, glass = "#5d7ba6") {
  if (!b.lamps || !lit) { rect(b, x, y, w, h, b.c(glass)); return; }
  b.ctx.save();
  b.ctx.shadowColor = "rgba(255,196,84,0.9)";
  b.ctx.shadowBlur = Math.max(w, h) * b.px * 1.1;
  rect(b, x, y, w, h, "#ffd977");
  b.ctx.restore();
}

export function blob(b: Brush, x: number, y: number, rx: number, ry: number, color: string, turn = 0) {
  b.ctx.beginPath();
  b.ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  b.ctx.fillStyle = color;
  b.ctx.fill();
}

export function line(b: Brush, points: readonly Point[], color: string, width: number, soft = false) {
  const { ctx } = b;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  if (soft && points.length > 2) trace(ctx, points);
  else for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke();
}

/** Draws a shape twice: the left half bright, the right half in the shade of the fold at x. */
export function folded(b: Brush, x: number, draw: (color: string) => void, bright: string, dark: string) {
  const { ctx } = b;
  draw(b.c(bright));
  ctx.save();
  flat(b);
  ctx.beginPath();
  ctx.rect(x, -9, 9, 18);
  ctx.clip();
  draw(b.c(dark));
  ctx.restore();
}
