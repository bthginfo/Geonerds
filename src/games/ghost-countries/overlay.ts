import type { Spot } from "@/games/jigsaw/region";
import { toScreen, type Size, type View } from "./camera";
import { DOT_PX, dotsOf, pathOf, toPlane } from "./night-map";
import type { Plane } from "./plane";

/** What lies over the map only for a moment: light that spreads from a country, the outline of the one that is meant, the star of a place. */

export interface Ground { plane: Plane; view: View; size: Size; ratio: number }
export interface Flash { code: string; age: number; ring: boolean }

export function drawFlash(ctx: CanvasRenderingContext2D, { plane, view, size, ratio }: Ground, { code, age, ring }: Flash) {
  const land = plane.byCode.get(code);
  if (!land) return;
  const [x, y] = toScreen(view, size, land.at), rest = 1 - age;
  ctx.save();
  if (ring) {
    ctx.globalAlpha = rest * 0.8; ctx.strokeStyle = "#ffdc9a"; ctx.lineWidth = 3 * rest + 0.5;
    ctx.beginPath(); ctx.arc(x, y, 20 + 70 * (1 - rest ** 2), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = rest ** 1.6 * 0.85; ctx.fillStyle = "#fffbe6";
  toPlane(ctx, view, size, ratio);
  ctx.fill(pathOf(land));
  ctx.restore();
}

/** Draws around a country; around its dot as well when it is only a dot. */
export function outline(ctx: CanvasRenderingContext2D, { plane, view, size, ratio }: Ground, code: string, color: string, width: number, fill?: string) {
  const land = plane.byCode.get(code);
  if (!land) return;
  ctx.save();
  const px = toPlane(ctx, view, size, ratio);
  ctx.lineJoin = "round";
  if (fill) { ctx.fillStyle = fill; ctx.fill(pathOf(land)); }
  ctx.strokeStyle = color; ctx.lineWidth = width * px;
  ctx.stroke(pathOf(land));
  ctx.restore();
  if (!dotsOf(plane, view, size).some((dot) => dot.land === land)) return;
  const [x, y] = toScreen(view, size, land.at);
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(x, y, DOT_PX + 5, 0, Math.PI * 2); ctx.stroke();
}

export const STAR_PX = 7;

export function drawStar(ctx: CanvasRenderingContext2D, [x, y]: Spot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 3 : STAR_PX, a = (i / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath();
  ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#1a0f3c"; ctx.lineWidth = 2.4; ctx.lineJoin = "round";
  ctx.stroke(); ctx.fill();
  ctx.restore();
}
