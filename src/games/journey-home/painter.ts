import { LINES, STATIONS } from "./network";
import { blossom, cloud, crescent, peaks, snowflake, waves } from "./ornaments";
import { lengthOf, linePoints, place, railOf, spot, type MapView, type Point } from "./view";

/** Paints the map as a Chinese paper cut: deep lacquer, a layer of cinnabar, a layer of cream, gold rails. */

export const PAPER = {
  ground: "#3b0e11", sea: "#4b1517", near: "#561a1a", nearEdge: "#3f1113",
  cinnabar: "#97291e", deep: "#4a100d", cream: "#f3e6c9", light: "#fffaf0",
  gold: "#e8b64c", goldLight: "#fbe3a0", goldDark: "#8a5a18", ink: "#2b100c",
};

type Ctx = CanvasRenderingContext2D;

/** A smooth closed curve through the middles of the edges. */
function ringPath(points: readonly Point[]): Path2D {
  const path = new Path2D(), n = points.length, middle = (i: number): Point => { const [a, b] = [points[i % n], points[(i + 1) % n]]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  path.moveTo(...middle(n - 1));
  for (let i = 0; i < n; i++) path.quadraticCurveTo(points[i][0], points[i][1], ...middle(i));
  path.closePath();
  return path;
}
const ring = (view: MapView, flat: readonly number[]): Point[] => Array.from({ length: flat.length / 2 }, (_, i) => place(view, [flat[2 * i], flat[2 * i + 1]]));

/** Even steps along a closed outline, with the direction pointing out of the land. */
function walk(points: readonly Point[], step: number): { at: Point; out: Point }[] {
  const n = points.length, total = lengthOf([...points, points[0]]), count = Math.max(6, Math.round(total / step)), pace = total / count, steps: { at: Point; out: Point }[] = [];
  const turning = points.reduce((sum, [x, y], i) => { const [u, v] = points[(i + 1) % n]; return sum + x * v - u * y; }, 0) > 0 ? 1 : -1;
  let edge = 0, passed = 0;
  for (let k = 0; k < count; k++) {
    const goal = k * pace;
    for (;;) {
      const [ax, ay] = points[edge % n], [bx, by] = points[(edge + 1) % n], long = Math.hypot(bx - ax, by - ay);
      if (passed + long >= goal || edge > 2 * n) {
        const t = long ? (goal - passed) / long : 0;
        steps.push({ at: [ax + (bx - ax) * t, ay + (by - ay) * t], out: long ? [(turning * (by - ay)) / long, (-turning * (bx - ax)) / long] : [0, -1] });
        break;
      }
      passed += long;
      edge++;
    }
  }
  return steps;
}

function sheet(view: MapView, ratio: number): Ctx {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(view.width * ratio);
  canvas.height = Math.round(view.height * ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.lineCap = ctx.lineJoin = "round";
  return ctx;
}
/** Lays a cut sheet on the picture; light comes from the upper left, so the shadow falls to the lower right, also through every hole. */
function lay(ctx: Ctx, layer: Ctx, ratio: number, [dx, dy, blur, dark]: readonly [number, number, number, number]) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = `rgb(20 4 2 / ${dark})`;
  ctx.shadowOffsetX = dx * ratio;
  ctx.shadowOffsetY = dy * ratio;
  ctx.shadowBlur = blur * ratio;
  ctx.drawImage(layer.canvas, 0, 0);
  ctx.restore();
}

/** Everything that never changes during a run. Drawn once for each size. */
export function paintMap(ctx: Ctx, view: MapView, ratio: number) {
  const { ui, layout } = view, land = layout.land.map((flat) => ring(view, flat)), shapes = land.map(ringPath);
  const stations = STATIONS.map(({ id }) => spot(view, id)), lines = LINES.map((_, i) => linePoints(view, i));
  const trace = (target: Ctx, points: readonly Point[]) => { target.beginPath(); points.forEach(([x, y], i) => (i ? target.lineTo(x, y) : target.moveTo(x, y))); };
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.lineCap = ctx.lineJoin = "round";

  // Ground: the sea with its waves, the neighbours as quiet shapes.
  ctx.fillStyle = PAPER.ground;
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.strokeStyle = PAPER.sea;
  ctx.lineWidth = 1.1 * ui;
  waves(ctx, view.width, view.height, 13 * ui);
  ctx.fillStyle = PAPER.near;
  ctx.strokeStyle = PAPER.nearEdge;
  ctx.lineWidth = 1.2 * ui;
  for (const flat of layout.near) { const path = ringPath(ring(view, flat)); ctx.fill(path); ctx.stroke(path); }

  // Cinnabar: a little larger than the land, with a border of lace. Where a railway leaves the land it carries it.
  const red = sheet(view, ratio), border = 4.6 * ui;
  red.fillStyle = red.strokeStyle = PAPER.cinnabar;
  red.lineWidth = border * 2;
  for (const path of shapes) { red.fill(path); red.stroke(path); }
  const lace = land.flatMap((points) => walk(points, 7.4 * ui)).map(({ at, out }): Point => [at[0] + out[0] * border, at[1] + out[1] * border]);
  for (const [x, y] of lace) { red.beginPath(); red.arc(x, y, 3.5 * ui, 0, 7); red.fill(); }
  red.lineWidth = 11 * ui;
  for (const points of lines) { trace(red, points); red.stroke(); }
  red.globalCompositeOperation = "destination-out";
  for (const [x, y] of lace) { red.beginPath(); red.arc(x, y, 1.15 * ui, 0, 7); red.fill(); }
  red.globalCompositeOperation = "source-over";
  red.strokeStyle = PAPER.deep;
  red.lineWidth = 8.5 * ui;
  for (const points of lines) { trace(red, points); red.stroke(); }
  lay(ctx, red, ratio, [2.5 * ui, 4.5 * ui, 9 * ui, 0.6]);

  // Cream: the land itself, with the rails and the patterns cut out of it.
  const cream = sheet(view, ratio);
  cream.fillStyle = PAPER.cream;
  for (const path of shapes) cream.fill(path);
  cream.globalCompositeOperation = "destination-out";
  cream.lineWidth = 6.2 * ui;
  for (const points of lines) { trace(cream, points); cream.stroke(); }
  const [, middleY] = spot(view, "beijing"), scale = Math.min(view.sx, view.sy);
  layout.motifs.forEach(([mx, my, mr], i) => {
    const [x, y] = place(view, [mx, my]), r = mr * scale * 0.9, east = x > spot(view, "beijing")[0] - 30 * view.sx, west = x < spot(view, "lanzhou")[0];
    if (y < middleY && east) snowflake(cream, x, y, r * 0.92, i);
    else if (west && r > 13 && y > spot(view, "xining")[1]) peaks(cream, x, y, r);
    else if (r > 10 && i % 2 === (west ? 0 : 1)) cloud(cream, x, y, r, i % 3 ? 1 : -1);
    else blossom(cream, x, y, r * 0.95, i * 1.3);
  });
  const quiet = (x: number, y: number) => stations.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > 15 * ui) && lines.every((points) => points.every(([px, py]) => Math.hypot(px - x, py - y) > 8 * ui));
  for (const points of land) for (const { at, out } of walk(points, 9.5 * ui)) {
    const x = at[0] - out[0] * 5 * ui, y = at[1] - out[1] * 5 * ui;
    if (quiet(x, y)) crescent(cream, x, y, 3.1 * ui, Math.atan2(out[0], -out[1]));
  }
  lay(ctx, cream, ratio, [1.3 * ui, 2.2 * ui, 3 * ui, 0.55]);

  rails(ctx, view);
  for (const [x, y] of stations) coin(ctx, x, y, 7.6 * ui);
  grain(ctx, view, ratio);
}

/** Gold inlay. One piece stands for half an hour. */
function rails(ctx: Ctx, view: MapView) {
  const { ui } = view;
  ctx.save();
  ctx.lineCap = "butt";
  LINES.forEach((_, i) => {
    const { points, piece, gap } = railOf(view, i);
    ctx.setLineDash([piece, gap]);
    ctx.lineDashOffset = -gap / 2;
    for (const [color, width, dx, dy] of [[PAPER.goldDark, 2.7, 0.5, 0.8], [PAPER.gold, 2.6, 0, 0]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * ui;
      ctx.beginPath();
      points.forEach(([x, y], k) => (k ? ctx.lineTo(x + dx * ui, y + dy * ui) : ctx.moveTo(x + dx * ui, y + dy * ui)));
      ctx.stroke();
    }
  });
  ctx.restore();
}

/** A station: an old coin with its square hole. */
function coin(ctx: Ctx, x: number, y: number, r: number) {
  const disc = (dx: number, dy: number, size: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + dx, y + dy, size, 0, 7); ctx.fill(); };
  disc(0, 0, r * 1.24, PAPER.deep);
  disc(r * 0.05, r * 0.13, r, PAPER.goldDark);
  disc(0, 0, r, PAPER.gold);
  ctx.strokeStyle = PAPER.goldLight;
  ctx.lineWidth = r * 0.13;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, Math.PI * 0.95, Math.PI * 1.75);
  ctx.stroke();
  ctx.strokeStyle = "rgb(138 90 24 / 0.65)";
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.7, 0, 7);
  ctx.stroke();
  const hole = r * 0.56;
  ctx.fillStyle = PAPER.deep;
  ctx.fillRect(x - hole / 2, y - hole / 2, hole, hole);
}

/** The faint tooth of real paper. */
function grain(ctx: Ctx, view: MapView, ratio: number) {
  const tile = document.createElement("canvas"), size = 128;
  tile.width = tile.height = size;
  const noise = tile.getContext("2d")!, data = noise.createImageData(size, size);
  let state = 11;
  for (let i = 0; i < data.data.length; i += 4) { state = (state * 48271) % 2147483647; const light = state % 2; data.data[i] = data.data[i + 1] = data.data[i + 2] = light * 255; data.data[i + 3] = (state >> 8) % 15; }
  noise.putImageData(data, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
  ctx.fillRect(0, 0, view.width * ratio, view.height * ratio);
  ctx.restore();
}
