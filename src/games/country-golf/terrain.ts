/**
 * Paints everything of a course that does not move into one canvas: sea with
 * depth steps, neighbours, the country as a slab of turf with its real relief,
 * sand along the shore and the fence on land borders.
 */
import { SAND_WIDTH, type Course, type Ring } from "./physics";

export interface Region { x: number; y: number; w: number; h: number }
/** What grows there decides the colours. */
export type Look = "meadow" | "tropic" | "desert" | "north" | "steppe";
/**
 * `half` is the same picture at half the size: quicker to draw, and better, when the whole country is in view.
 * Outside `solid` the map fades out; what is seen there is `far`, land without any detail.
 */
export interface Terrain extends Region { canvas: HTMLCanvasElement; half: HTMLCanvasElement; far: (Region & { canvas: HTMLCanvasElement }) | null; solid: [left: number, top: number, right: number, bottom: number]; scale: number }

/**
 * Between two steps. `true` after a good deal of drawing: the browser only takes
 * note of it and carries it out once the script lets go, so it needs a break now.
 */
export type Pause = boolean | void;

type Stop = [at: number, r: number, g: number, b: number];
const TINTS: Record<Look, Stop[]> = {
  meadow: [[0, 116, 192, 84], [0.1, 134, 200, 88], [0.24, 171, 208, 98], [0.4, 211, 204, 116], [0.58, 211, 172, 104], [0.76, 184, 146, 116], [0.88, 224, 218, 208], [1, 255, 255, 255]],
  tropic: [[0, 78, 176, 92], [0.1, 98, 188, 90], [0.24, 142, 200, 92], [0.4, 196, 202, 104], [0.58, 206, 168, 100], [0.76, 176, 138, 110], [0.88, 220, 214, 204], [1, 255, 255, 255]],
  desert: [[0, 226, 182, 112], [0.1, 231, 186, 116], [0.24, 226, 168, 102], [0.4, 214, 144, 90], [0.58, 192, 122, 86], [0.76, 164, 108, 90], [0.9, 206, 176, 160], [1, 246, 238, 230]],
  north: [[0, 104, 178, 104], [0.12, 128, 188, 106], [0.28, 164, 194, 118], [0.46, 192, 188, 138], [0.62, 180, 170, 150], [0.74, 206, 206, 200], [0.86, 240, 243, 244], [1, 255, 255, 255]],
  steppe: [[0, 164, 200, 92], [0.12, 186, 206, 98], [0.26, 210, 204, 110], [0.42, 218, 186, 108], [0.6, 206, 158, 100], [0.78, 178, 140, 116], [0.9, 222, 216, 208], [1, 255, 255, 255]],
};
const SHADE: Record<Look, [number, number, number]> = { meadow: [24, 74, 74], tropic: [14, 66, 72], desert: [112, 52, 62], north: [32, 70, 92], steppe: [70, 70, 70] };

const SNOW_SHADE: [number, number, number] = [104, 136, 170];

export const SEA = "#2a7d9b";
const DEPTHS: [reach: number, colour: string][] = [[44, "#2f86a3"], [27, "#3c96af"], [14, "#55abbd"], [5.5, "#7fc7cd"]];
const FOAM = "#e6f7f1", NEAR = "#a9bdae", NEAR_EDGE = "#c9d6c6", NEAR_LINE = "rgba(255,255,255,.62)", SAND = "#f4dfa8", SAND_EDGE = "#fff3cf";
/** Height of the slab above the water. */
const SLAB = 4;

export function trace(rings: readonly Ring[], closed = true): Path2D {
  const path = new Path2D();
  for (const ring of rings) {
    path.moveTo(ring[0], ring[1]);
    for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1]);
    if (closed) path.closePath();
  }
  return path;
}

// ── Relief ────────────────────────────────────────────────────────────

/** Catmull-Rom in both directions: `f` samples for every one. Pauses every few rows. */
export function* enlarge(source: Float32Array, w: number, h: number, f: number): Generator<void, { values: Float32Array; W: number; H: number }> {
  const W = (w - 1) * f + 1, H = (h - 1) * f + 1, rows = new Float32Array(W * h), out = new Float32Array(W * H);
  const weights = Array.from({ length: f }, (_, i) => { const t = i / f, t2 = t * t, t3 = t2 * t; return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]; });
  for (let y = 0; y < h; y++) {
    if (y % 48 === 47) yield;
    for (let x = 0, r = y * w; x < W; x++) {
      const c = Math.floor(x / f), k = weights[x % f];
      rows[y * W + x] = source[r + Math.max(0, c - 1)] * k[0] + source[r + c] * k[1] + source[r + Math.min(w - 1, c + 1)] * k[2] + source[r + Math.min(w - 1, c + 2)] * k[3];
    }
  }
  for (let y = 0; y < H; y++) {
    if (y % 96 === 95) yield;
    const c = Math.floor(y / f), k = weights[y % f], a = Math.max(0, c - 1) * W, b = c * W, d = Math.min(h - 1, c + 1) * W, e = Math.min(h - 1, c + 2) * W, r = y * W;
    for (let x = 0; x < W; x++) out[r + x] = rows[a + x] * k[0] + rows[b + x] * k[1] + rows[d + x] * k[2] + rows[e + x] * k[3];
  }
  return { values: out, W, H };
}

const TILE = 256;
let grainTile: Float32Array | null = null;
/** Repeating noise in several sizes, for the turf. */
function grain(): Float32Array {
  if (grainTile) return grainTile;
  const value = new Float32Array(TILE * TILE);
  let state = 1234567;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  for (const [cells, weight] of [[16, 0.5], [32, 0.3], [64, 0.2]] as const) {
    const knots = Float32Array.from({ length: cells * cells }, random), size = TILE / cells;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const u = x / size, v = y / size, c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (dx: number, dy: number) => knots[((r + dy) % cells) * cells + ((c + dx) % cells)];
      value[y * TILE + x] += weight * ((at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy - 0.5) * 2;
    }
  }
  return (grainTile = value);
}

export function newCanvas(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

/** Averages over neighbouring cells three times in both directions, then takes back a share of the original. */
export function* calm(source: Float32Array, w: number, h: number, share: number): Generator<void, Float32Array> {
  const values = Float32Array.from(source), line = new Float32Array(Math.max(w, h));
  const run = (base: number, length: number, stride: number) => {
    for (let i = 0; i < length; i++) line[i] = (values[base + Math.max(0, i - 1) * stride] + values[base + i * stride] + values[base + Math.min(length - 1, i + 1) * stride]) / 3;
    for (let i = 0; i < length; i++) values[base + i * stride] = line[i];
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) run(y * w, w, 1);
    yield;
    for (let x = 0; x < w; x++) run(x, h, w);
    yield;
  }
  for (let i = 0; i < values.length; i++) values[i] += (source[i] - values[i]) * share;
  return values;
}

/** Heights of the terraces, in metres: close together in the lowlands. */
const TERRACES = [0, 60, 150, 280, 450, 650, 900, 1200, 1550, 1950, 2400, 2900, 3450, 4050, 4700, 5400, 6200, 7000, 7800, 9000];

/** The turf: height as colour, slope as light and shade. Pauses every few rows. */
function* paintRelief(course: Course, look: Look, scale: number): Generator<Pause, { canvas: HTMLCanvasElement } & Region> {
  const { relief } = course, f = Math.round(Math.min(4, Math.max(2.4, scale * 0.85)) * relief.step);
  const { values, W, H } = yield* enlarge(yield* calm(relief.metres, relief.w, relief.h, 0.3), relief.w, relief.h, f);
  yield;
  const dense = f / relief.step, canvas = newCanvas(W, H), context = canvas.getContext("2d")!, image = context.createImageData(W, H), pixels = image.data;
  let top = 0;
  for (let i = 0; i < relief.metres.length; i++) if (relief.metres[i] > top) top = relief.metres[i];
  const span = Math.min(5400, Math.max(1500, top * 0.86)), noise = grain(), stops = TINTS[look], snow = 0.84;
  // One colour per terrace, taken at its middle.
  const colours = TERRACES.slice(1).map((high, k) => {
    const t = Math.min(1, (TERRACES[k] + (Math.min(high, span) - TERRACES[k]) * 0.5) / span), at = Math.max(1, stops.findIndex((s) => s[0] >= t)), a = stops[at - 1], c = stops[at], mix = Math.max(0, Math.min(1, (t - a[0]) / (c[0] - a[0])));
    return { r: a[1] + (c[1] - a[1]) * mix, g: a[2] + (c[2] - a[2]) * mix, b: a[3] + (c[3] - a[3]) * mix, shade: t > snow ? SNOW_SHADE : SHADE[look] };
  });
  const { ground, cols, rows } = course;
  for (let y = 1; y < H - 1; y++) {
    if (y % 24 === 0) yield;
    const uy = relief.y + y / dense, row = Math.min(rows - 2, Math.max(1, Math.floor(uy)));
    for (let x = 1; x < W - 1; x++) {
      const ux = relief.x + x / dense, col = Math.min(cols - 2, Math.max(1, Math.floor(ux))), cell = row * cols + col;
      // Two cells beyond the edge are painted too, the outline cuts them off.
      if (!(ground[cell] | ground[cell - 1] | ground[cell + 1] | ground[cell - cols] | ground[cell + cols])) continue;
      const i = y * W + x, g = (y & 255) * TILE + (x & 255), metres = Math.max(0, values[i]);
      const dx = ((values[i + 1] - values[i - 1]) * dense) / 2, dy = ((values[i + W] - values[i - W]) * dense) / 2, steep = Math.sqrt(dx * dx + dy * dy);
      const squeeze = 1 / (52 * (1 + steep / 150)), nx = -dx * squeeze, ny = -dy * squeeze;
      const light = (nx * -0.5 + ny * -0.62 + 0.6) / (0.6 * Math.sqrt(nx * nx + ny * ny + 1));
      let k = 0;
      while (metres >= TERRACES[k + 1]) k++;
      // The edge of a terrace catches light on one side and throws a shadow on the other.
      const under = k ? (metres - TERRACES[k]) / (steep + 0.01) : 9, over = (TERRACES[k + 1] - metres) / (steep + 0.01), facing = steep > 0.5 ? (dx * 0.5 + dy * 0.62) / (steep * 0.8) : 0;
      let edge = 0;
      if (under < 0.7 && facing > 0) edge = facing * 0.34 * (1 - under / 0.7); else if (over < 1.1 && facing < 0) edge = facing * 0.3 * (1 - over / 1.1);
      const lit = Math.max(0, light + edge * Math.min(1, (under + over) / 2.4)), colour = colours[k], { shade } = colour;
      let { r, g: green, b } = colour;
      if (lit < 1) {
        const m = 0.68 * (1 - Math.exp(-(1 - lit) * 1.25));
        r += (shade[0] - r) * m; green += (shade[1] - green) * m; b += (shade[2] - b) * m;
      } else {
        const m = 0.6 * (1 - Math.exp(-(lit - 1) * 1.3));
        r += (255 - r) * m; green += (251 - green) * m; b += (214 - b) * m;
      }
      // Mown in broad stripes where it is flat.
      const stripe = ((((ux * 0.86 + uy * 0.5) / 9) & 1 ? 1 : -1) * 3.4) / (1 + (steep / 22) ** 2) + noise[g] * 3.4, p = i * 4;
      pixels[p] = r + stripe; pixels[p + 1] = green + stripe; pixels[p + 2] = b + stripe * 0.7; pixels[p + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return { canvas, x: relief.x - 0.5 / dense, y: relief.y - 0.5 / dense, w: W / dense, h: H / dense };
}

let turfTile: HTMLCanvasElement | null = null;
/** Fine blades, so that the turf stays crisp however close the camera is. */
function blades(): HTMLCanvasElement {
  if (turfTile) return turfTile;
  const canvas = newCanvas(192, 192), context = canvas.getContext("2d")!;
  let state = 77;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  context.lineCap = "round";
  for (let i = 0; i < 620; i++) {
    const x = random() * 192, y = random() * 192, lean = random() * 2.4 - 1.2, long = 1.6 + random() * 2.2;
    context.strokeStyle = random() < 0.55 ? "rgba(18,58,36,.1)" : "rgba(255,255,236,.13)";
    context.lineWidth = 0.9 + random() * 0.7;
    for (const [ox, oy] of [[0, 0], [192, 0], [0, 192], [-192, 0], [0, -192]]) { context.beginPath(); context.moveTo(x + ox, y + oy); context.lineTo(x + ox + lean, y + oy - long); context.stroke(); }
  }
  return (turfTile = canvas);
}

// ── Edges ─────────────────────────────────────────────────────────────

/** Points at equal distances along a line. */
function along(line: ArrayLike<number>, gap: number): number[] {
  const points: number[] = [];
  let rest = gap / 2;
  for (let i = 2; i < line.length; i += 2) {
    const x = line[i - 2], y = line[i - 1], dx = line[i] - x, dy = line[i + 1] - y, length = Math.hypot(dx, dy);
    let at = rest;
    for (; at <= length; at += gap) points.push(x + (dx * at) / length, y + (dy * at) / length);
    rest = at - length;
  }
  return points;
}

function paintFence(context: CanvasRenderingContext2D, fences: readonly Ring[]) {
  const lines = trace(fences, false);
  context.lineCap = "round";
  context.lineJoin = "round";
  const rail = (dx: number, dy: number, width: number, colour: string) => { context.save(); context.translate(dx, dy); context.lineWidth = width; context.strokeStyle = colour; context.stroke(lines); context.restore(); };
  rail(1.5, 1.3, 2.6, "rgba(16,44,40,.26)");
  const posts = fences.flatMap((f) => along(f, 5.2));
  const order = Array.from({ length: posts.length / 2 }, (_, i) => i).sort((a, b) => posts[a * 2 + 1] - posts[b * 2 + 1]);
  rail(0, -1.1, 0.9, "#d9e0dc");
  rail(0, -3, 0.9, "#ffffff");
  for (const i of order) {
    const x = posts[i * 2], y = posts[i * 2 + 1];
    context.fillStyle = "rgba(34,66,66,.4)";
    context.fillRect(x - 0.95, y - 4.7, 2.3, 5.4);
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.moveTo(x - 0.9, y + 0.3);
    context.lineTo(x - 0.9, y - 4.5);
    context.lineTo(x, y - 5.6);
    context.lineTo(x + 0.9, y - 4.5);
    context.lineTo(x + 0.9, y + 0.3);
    context.fill();
  }
}

// ── Around the map ────────────────────────────────────────────────────

/** The sea in steps that follow the coast. */
function* paintSea(context: CanvasRenderingContext2D, coast: Path2D): Generator<Pause, void> {
  for (const [reach, colour] of DEPTHS) {
    context.lineWidth = reach * 2 + 1.1;
    context.strokeStyle = "rgba(214,243,240,.34)";
    context.stroke(coast);
    yield true;
    context.lineWidth = reach * 2;
    context.strokeStyle = colour;
    context.stroke(coast);
    yield true;
  }
}

/** Neighbours lie flat and pale. */
function paintNear(context: CanvasRenderingContext2D, land: Path2D) {
  context.lineWidth = 2.6;
  context.strokeStyle = NEAR_EDGE;
  context.stroke(land);
  context.fillStyle = NEAR;
  context.fill(land, "evenodd");
}

function* paintFar({ far: { box: [left, top, right, bottom], rings } }: Course): Generator<Pause, Region & { canvas: HTMLCanvasElement }> {
  const w = right - left, h = bottom - top, scale = Math.min(1.8, Math.sqrt(1.7e6 / (w * h))), canvas = newCanvas(w * scale, h * scale), context = canvas.getContext("2d", { alpha: false })!, land = trace(rings);
  context.fillStyle = SEA;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  context.lineJoin = "round";
  yield* paintSea(context, land);
  paintNear(context, land);
  yield true;
  return { canvas, x: left, y: top, w, h };
}

// ── All together ──────────────────────────────────────────────────────

/**
 * Runs in small steps, so that the next course can be painted while this one is played.
 * `flat` leaves out everything that suggests height at the edges, for the cover's model.
 */
export function* paintTerrain(course: Course, scale: number, look: Look, flat = false): Generator<Pause, Terrain> {
  const canvas = newCanvas(2 * Math.round((course.w * scale) / 2), 2 * Math.round((course.h * scale) / 2)), context = canvas.getContext("2d")!;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.lineJoin = "round";
  context.lineCap = "round";
  context.fillStyle = SEA;
  context.fillRect(0, 0, course.w, course.h);
  yield true;
  const land = trace(course.land), near = trace(course.near), coast = trace([...course.land, ...course.near]);
  yield* paintSea(context, coast);
  paintNear(context, near);
  context.lineWidth = 0.9;
  context.strokeStyle = NEAR_LINE;
  context.stroke(trace(course.lines, false));
  yield true;

  // The country: a slab with a shadow, a cut edge and turf on top.
  // Soft by layers: a real blur over a picture of this size would stop a phone for a moment.
  context.save();
  context.translate(flat ? 6 : 2.5, SLAB + 3);
  context.strokeStyle = context.fillStyle = "rgba(6,38,52,.085)";
  for (const width of [12, 9.4, 7, 4.8, 2.8, 1]) {
    context.lineWidth = width;
    context.stroke(land);
    context.fill(land, "evenodd");
    if (width === 7) yield true;
  }
  context.restore();
  yield true;
  if (!flat) {
    context.save();
    context.translate(0, SLAB);
    context.lineWidth = 2.2;
    context.strokeStyle = FOAM;
    context.stroke(land);
    context.restore();
    const steps = Math.max(3, Math.ceil(SLAB * scale));
    for (let i = steps; i > 0; i--) {
      const t = i / steps;
      context.fillStyle = `rgb(${Math.round(214 - 92 * t)},${Math.round(172 - 84 * t)},${Math.round(116 - 56 * t)})`;
      context.save();
      context.translate(0, SLAB * t);
      context.fill(land, "evenodd");
      context.restore();
      if (i % 5 === 1) yield true;
    }
  }
  const turf = yield* paintRelief(course, look, scale), { fences, shores } = course.edges;
  yield true;
  const lawn = context.createPattern(blades(), "repeat")!, shore = trace(shores, false), bands = 6, rows = Math.ceil(canvas.height / bands);
  lawn.setTransform(new DOMMatrix().scale(1 / Math.min(scale, 4)));
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.lineCap = "butt";
  // The bands meet on whole pixels, so no seam shows.
  for (let i = 0; i < bands; i++) {
    context.save();
    context.beginPath();
    context.rect(0, (i * rows) / scale, course.w + 1, rows / scale);
    context.clip();
    context.clip(land, "evenodd");
    context.drawImage(turf.canvas, turf.x, turf.y, turf.w, turf.h);
    context.fillStyle = lawn;
    context.fillRect(0, (i * rows) / scale, course.w + 1, rows / scale);
    for (const [width, colour] of [[SAND_WIDTH * 2 + 2.4, "rgba(60,96,60,.2)"], [SAND_WIDTH * 2, SAND], [SAND_WIDTH * 0.8, SAND_EDGE]] as const) {
      context.lineWidth = width;
      context.strokeStyle = colour;
      context.stroke(shore);
    }
    context.restore();
    yield true;
  }
  turf.canvas.width = turf.canvas.height = 0;
  const { w, h, view: [left, top, right, bottom] } = course, solid: Terrain["solid"] = [0, 0, w, h];
  if (flat) return { x: 0, y: 0, w, h, canvas, half: canvas, far: null, solid, scale };
  paintFence(context, fences);
  yield true;
  const far = yield* paintFar(course);
  // The map fades into that, as gently as there is room for.
  context.globalCompositeOperation = "destination-out";
  [[0, 0, 1, 0, left], [0, 0, 0, 1, top], [w, 0, -1, 0, w - right], [0, h, 0, -1, h - bottom]].forEach(([x, y, dx, dy, room], side) => {
    const reach = Math.max(38, Math.min(150, room - 4)), gradient = context.createLinearGradient(x, y, x + dx * reach, y + dy * reach);
    for (const [at, alpha] of [[0, 1], [0.12, 0.97], [0.4, 0.66], [0.7, 0.24], [0.88, 0.05], [1, 0]]) gradient.addColorStop(at, `rgba(0,0,0,${alpha})`);
    context.fillStyle = gradient;
    context.fillRect(dx < 0 ? w - reach : 0, dy < 0 ? h - reach : 0, dx ? reach : w, dy ? reach : h);
    solid[side] += (dx + dy) * reach;
  });
  yield true;
  // At exactly half the size the plain filter already averages four pixels each.
  const half = newCanvas(canvas.width / 2, canvas.height / 2), small = half.getContext("2d")!;
  small.imageSmoothingQuality = "low";
  small.drawImage(canvas, 0, 0, half.width, half.height);
  yield true;
  return { x: 0, y: 0, w, h, canvas, half, far, solid, scale };
}
