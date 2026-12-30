import { getCountryByCca3 } from "@/data/countries";
import { sizeOf, type Spot } from "@/games/jigsaw/region";
import { fromScreen, toScreen, type Size, type View } from "./camera";
import type { Land, Plane } from "./plane";

/** Paints a region: by moonlight, the way it looks in the light of the lantern, and the countries that were tapped. */

/** What a tapped country turned out to be. */
export type Mark = "found" | "wrong" | "missed";
export type Marks = ReadonlyMap<string, Mark>;

/** Paper colours for the lantern light. None is close to the green and red that stand for right and wrong. */
const PAPER = ["#d4b06f", "#cf9560", "#9da070", "#7a9ba6", "#ad8bad", "#cba08f"];
const NIGHT = { land: "#2f3270", edge: "#7a80d2", border: "#a3a8ee", quiet: "#262a60", dot: "#c9cdff" };
const LIT = { sea: "#1f5a8a", shore: "rgba(150,206,228,.36)", ink: "#40251f", quiet: "#b3a585" };
const MARKS: Record<Mark, { top: string; bottom: string; line: string; glow?: string }> = {
  found: { top: "#ffe9a8", bottom: "#ffa73f", line: "#fff3cf", glow: "#ff9a2e" },
  wrong: { top: "#9c4358", bottom: "#7a2f46", line: "#f2a3ad" },
  missed: { top: "#e3e4ff", bottom: "#a9adf5", line: "#ffffff", glow: "#8d8cff" },
};

/** Countries smaller than this on the screen get a dot, or nobody would find them. */
const DOTTED_PX = 13;
export const DOT_PX = 5;

const paths = new WeakMap<Land, Path2D>();

export function pathOf(land: Land): Path2D {
  let path = paths.get(land);
  if (!path) {
    path = new Path2D();
    for (const ring of land.rings) {
      ring.forEach(([x, y], i) => { if (i) path!.lineTo(x, y); else path!.moveTo(x, y); });
      path.closePath();
    }
    paths.set(land, path);
  }
  return path;
}

/** Neighbours get different colours, always the same ones for the same map. */
export function paperColors(plane: Plane): Map<Land, string> {
  const taken = new Map<string, number>(), colors = new Map<Land, string>();
  plane.lands.forEach((land, index) => {
    const borders = land.code ? getCountryByCca3(land.code)?.borders ?? [] : [];
    const near = new Set(borders.map((code) => taken.get(code)));
    let pick = (index * 7 + 3) % PAPER.length;
    for (let i = 0; i < PAPER.length && near.has(pick); i++) pick = (pick + 1) % PAPER.length;
    if (land.code) taken.set(land.code, pick);
    colors.set(land, PAPER[pick]);
  });
  return colors;
}

/** Sets the context so that plane coordinates can be drawn; returns the width of one pixel. */
export function toPlane(ctx: CanvasRenderingContext2D, view: View, { width, height }: Size, ratio: number): number {
  ctx.setTransform(view.k * ratio, 0, 0, view.k * ratio, (width / 2 - view.cx * view.k) * ratio, (height / 2 - view.cy * view.k) * ratio);
  return 1 / view.k;
}

function visible(plane: Plane, view: View, size: Size): Land[] {
  const [x0, y0] = fromScreen(view, size, [0, 0]), [x1, y1] = fromScreen(view, size, [size.width, size.height]);
  return plane.lands.filter(({ box: [[a, b], [c, d]] }) => c >= x0 && a <= x1 && d >= y0 && b <= y1);
}

/** Countries in play that are only a dot at this size, with their place on the screen. */
export function dotsOf(plane: Plane, view: View, size: Size): { land: Land; at: Spot }[] {
  return plane.lands.flatMap((land) => {
    if (!land.code || !land.room || plane.byCode.get(land.code) !== land || sizeOf(land.main) * view.k >= DOTTED_PX) return [];
    const at = toScreen(view, size, land.at);
    return at[0] > -40 && at[1] > -40 && at[0] < size.width + 40 && at[1] < size.height + 40 ? [{ land, at }] : [];
  });
}

export interface Sheet { ctx: CanvasRenderingContext2D; view: View; size: Size; ratio: number }

function clear({ ctx, size, ratio }: Sheet) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, Math.ceil(size.width * ratio), Math.ceil(size.height * ratio));
}

export function paintNight(sheet: Sheet, plane: Plane) {
  const { ctx, view, size, ratio } = sheet;
  clear(sheet);
  const lands = visible(plane, view, size), px = toPlane(ctx, view, size, ratio);
  ctx.lineJoin = "round";
  // The land lies on the sea like cut paper: a shadow to the lower right, moonlight on the upper left edge.
  ctx.fillStyle = NIGHT.edge;
  ctx.shadowColor = "rgba(3,4,24,.75)"; ctx.shadowBlur = 9 * ratio; ctx.shadowOffsetX = 2.5 * ratio; ctx.shadowOffsetY = 4 * ratio;
  ctx.translate(-0.9 * px, -1.1 * px);
  for (const land of lands) ctx.fill(pathOf(land));
  ctx.translate(0.9 * px, 1.1 * px);
  ctx.shadowColor = "transparent"; ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
  for (const land of lands) {
    ctx.fillStyle = land.code ? NIGHT.land : NIGHT.quiet;
    ctx.fill(pathOf(land));
  }
  ctx.strokeStyle = NIGHT.border; ctx.lineWidth = px;
  for (const land of lands) ctx.stroke(pathOf(land));
  paintDots(sheet, plane, () => ({ color: NIGHT.dot, radius: DOT_PX }));
}

export function paintLit(sheet: Sheet, plane: Plane, colors: ReadonlyMap<Land, string>) {
  const { ctx, view, size, ratio } = sheet;
  clear(sheet);
  ctx.fillStyle = LIT.sea;
  ctx.fillRect(0, 0, size.width * ratio, size.height * ratio);
  const lands = visible(plane, view, size), px = toPlane(ctx, view, size, ratio);
  ctx.lineJoin = "round";
  ctx.strokeStyle = LIT.shore; ctx.lineWidth = 7 * px;
  for (const land of lands) ctx.stroke(pathOf(land));
  ctx.strokeStyle = LIT.ink; ctx.lineWidth = 1.4 * px;
  for (const land of lands) {
    ctx.fillStyle = land.code ? colors.get(land) ?? PAPER[0] : LIT.quiet;
    ctx.fill(pathOf(land)); ctx.stroke(pathOf(land));
  }
  // A flame makes every colour warmer.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "soft-light";
  ctx.fillStyle = "rgba(255,170,84,.34)";
  ctx.fillRect(0, 0, size.width * ratio, size.height * ratio);
  ctx.globalCompositeOperation = "source-over";
  paintDots(sheet, plane, () => ({ color: NIGHT.dot, radius: DOT_PX }));
}

/** Tapped countries, to be laid over the map. */
export function paintMarks(sheet: Sheet, plane: Plane, marks: Marks) {
  const { ctx, view, size, ratio } = sheet;
  clear(sheet);
  if (!marks.size) return;
  const px = toPlane(ctx, view, size, ratio);
  ctx.lineJoin = "round";
  const order: Mark[] = ["wrong", "missed", "found"];
  for (const kind of order) for (const [code, mark] of marks) {
    const land = plane.byCode.get(code);
    if (mark !== kind || !land) continue;
    const { top, bottom, line, glow } = MARKS[kind], fill = ctx.createLinearGradient(0, land.main[0][1], 0, land.main[1][1]);
    fill.addColorStop(0, top); fill.addColorStop(1, bottom);
    ctx.fillStyle = fill;
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 16 * ratio; }
    ctx.fill(pathOf(land));
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
    ctx.strokeStyle = line; ctx.lineWidth = 1.2 * px;
    ctx.stroke(pathOf(land));
  }
  // Very small countries lie on top, whatever their large neighbours turned out to be.
  paintDots(sheet, plane, (code) => { const mark = marks.get(code); return mark ? { color: MARKS[mark].bottom, radius: DOT_PX + 1.5 } : { color: NIGHT.dot, radius: DOT_PX }; });
}

function paintDots({ ctx, view, size, ratio }: Sheet, plane: Plane, look: (code: string) => { color: string; radius: number }) {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.strokeStyle = "#151640"; ctx.lineWidth = 1.6;
  for (const { land, at: [x, y] } of dotsOf(plane, view, size)) {
    const { color, radius } = look(land.code!);
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill(); ctx.stroke();
  }
}
