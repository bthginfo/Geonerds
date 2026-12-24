/**
 * The course and everything that moves the ball. This file imports nothing:
 * scripts/build-golf-courses.mjs and the tests run exactly what players play.
 * Lengths are course units; at normal zoom one unit is about one pixel on a phone.
 */

export const BALL_R = 5;
export const CUP_R = 8;
/** A full stroke rolls this far on flat ground. */
export const MAX_RANGE = 130;
export const STEP = 1 / 240;
/** Rolling friction, units per second squared. */
const FRICTION = 90;
const SAND_FRICTION = 2.1;
/** The part of the friction the steepest slope can take away. Below one, so every ball comes to rest. */
const MAX_SLOPE = 0.9;
/** Height difference per unit, in metres, that brings half of it. Gentle ground stays far below. */
const HALF_SLOPE = 13;
/** A ball faster than this runs over the cup. */
export const CAPTURE_SPEED = 66;
const REST_SPEED = 4;
/** Sand along every shore. */
export const SAND_WIDTH = 5.5;
export const MAX_STEPS = 14 / STEP;
/** After this many strokes the ball is picked up. */
export const MAX_STROKES = 8;
/** On hard, the flag can be seen from this far away. */
export const SIGHT = 45;
/** How far a stroke rolls on flat ground, for a power from 0 to 1. Weak strokes get finer steps. */
export const rangeFor = (power: number) => MAX_RANGE * Math.max(0, Math.min(1, power)) ** 1.35;

// ── File format ───────────────────────────────────────────────────────

/** [name, German name if different, x, y, metres above sea level, 1 for the capital] */
export type CityRow = [string, string | 0, number, number, number, 0 | 1];

export interface HoleRow {
  /** Course id and number, e.g. "ESP-3"; stable, it is the key for repeats. */
  id: string;
  /** Tee and hole as indices into the cities. */
  from: number;
  to: number;
  /** 1 known by most, 2, 3 for connoisseurs. */
  level: 1 | 2 | 3;
  /** Par on easy, medium and hard. */
  par: [number, number, number];
  /** Straight line in reality. */
  km: number;
  /** Highest ground on that line, in metres. */
  top: number;
}

export interface CourseFile {
  id: string;
  w: number;
  h: number;
  /** Kilometres per unit. */
  km: number;
  /** Left, top, right, bottom of the land worth showing at once. */
  view: [number, number, number, number];
  /** Rings, see encodeRing. Inner rings are lakes and enclaves. */
  land: string[];
  /** Per ring of land: first and last vertex of every stretch that is a fence. */
  fence: number[][];
  /** Land of other countries. */
  near: string[];
  /** Borders between other countries. */
  lines: string[];
  /** Neighbours by cca3, where there is room for the name. */
  names: [string, number, number][];
  /** Coarse land around the map, for screens that show more than it: rings at an eighth of their size inside a box [left, top, right, bottom]. */
  far: { box: [number, number, number, number]; rings: string[] };
  relief: { x: number; y: number; w: number; h: number; step: number; top: number; data: string };
  cities: CityRow[];
  holes: HoleRow[];
}

export type Ring = Float64Array;

// Everything long is text in a 90-letter alphabet: small numbers take one letter, larger ones three.
const ALPHABET = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => c !== "\\").join("");
const LETTERS = 90;
const WIDE = "!";
const VALUE = new Map([...ALPHABET].map((c, i) => [c, i]));
const zigzag = (n: number) => (n > 0 ? n * 2 - 1 : -n * 2);
const unzigzag = (z: number) => (z & 1 ? (z + 1) / 2 : -z / 2);
const letter = (z: number) => (z < LETTERS ? ALPHABET[z] : WIDE + ALPHABET[Math.floor(z / LETTERS)] + ALPHABET[z % LETTERS]);

/** Points in quarter units: the first one absolute, then steps. */
export function encodeRing(points: ArrayLike<number>): string {
  let code = "", x = 0, y = 0;
  for (let i = 0; i < points.length; i += 2) {
    const px = Math.round(points[i] * 4), py = Math.round(points[i + 1] * 4);
    code += letter(zigzag(px - x)) + letter(zigzag(py - y));
    x = px; y = py;
  }
  return code;
}

export function decodeRing(code: string): Ring {
  const values: number[] = [];
  for (let at = 0; at < code.length; ) {
    if (code[at] === WIDE) { values.push(unzigzag(VALUE.get(code[at + 1])! * LETTERS + VALUE.get(code[at + 2])!)); at += 3; } else values.push(unzigzag(VALUE.get(code[at++])!));
  }
  const ring = new Float64Array(values.length);
  let x = 0, y = 0;
  for (let i = 0; i < values.length; i += 2) {
    x += values[i]; y += values[i + 1];
    ring[i] = x / 4; ring[i + 1] = y / 4;
  }
  return ring;
}

// Heights are bytes on a square-root scale: fine steps in the plains, coarse ones in high mountains.
// Each cell is guessed from its neighbours; only the errors are stored, two small ones per letter.
const guess = (left: number, up: number, corner: number) => {
  const max = left > up ? left : up, min = left > up ? up : left;
  return corner >= max ? min : corner <= min ? max : left + up - corner;
};
const guessAt = (seen: Int32Array, i: number, x: number, y: number, w: number) => guess(x ? seen[i - 1] : 0, y ? seen[i - w] : 0, x && y ? seen[i - w - 1] : 0);
/** The letters below 81 are pairs of errors from -4 to 4; these two come after them. */
const RUN = ALPHABET[81], ONE = ALPHABET[82];

/** `known` marks the cells that matter; the rest cost next to nothing. */
export function encodeHeights(bytes: Uint8Array, known: Uint8Array, w: number, h: number): string {
  const errors: number[] = [], seen = new Int32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = guessAt(seen, i, x, y, w), value = known[i] ? bytes[i] : p;
    seen[i] = value;
    errors.push(value - p);
  }
  let code = "";
  for (let i = 0; i < errors.length; ) {
    let run = 0;
    while (i + run < errors.length && errors[i + run] === 0 && run < LETTERS * LETTERS - 1) run++;
    if (run >= 7) { code += RUN + ALPHABET[Math.floor(run / LETTERS)] + ALPHABET[run % LETTERS]; i += run; continue; }
    const a = errors[i], b = errors[i + 1] ?? 0;
    if (Math.abs(a) <= 4 && Math.abs(b) <= 4) { code += ALPHABET[(a + 4) * 9 + b + 4]; i += 2; } else { code += ONE + letter(zigzag(a)); i++; }
  }
  return code;
}

export function decodeHeights(code: string, w: number, h: number, top: number): Float32Array {
  const errors = new Int16Array(w * h + 1), seen = new Int32Array(w * h), metres = new Float32Array(w * h);
  for (let at = 0, i = 0; at < code.length; ) {
    const c = code[at++];
    if (c === RUN) { i += VALUE.get(code[at])! * LETTERS + VALUE.get(code[at + 1])!; at += 2; continue; }
    if (c === ONE) {
      if (code[at] === WIDE) { errors[i++] = unzigzag(VALUE.get(code[at + 1])! * LETTERS + VALUE.get(code[at + 2])!); at += 3; } else errors[i++] = unzigzag(VALUE.get(code[at++])!);
      continue;
    }
    const pair = VALUE.get(c)!;
    errors[i++] = Math.floor(pair / 9) - 4; errors[i++] = (pair % 9) - 4;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    seen[i] = guessAt(seen, i, x, y, w) + errors[i];
    metres[i] = (seen[i] / 255) ** 2 * top;
  }
  return metres;
}

// ── Course ────────────────────────────────────────────────────────────

export const WATER = 0, GRASS = 1, SAND = 2;

export interface Course {
  id: string;
  w: number;
  h: number;
  km: number;
  view: [number, number, number, number];
  land: Ring[];
  near: Ring[];
  lines: Ring[];
  names: [string, number, number][];
  far: { box: [number, number, number, number]; rings: Ring[] };
  cities: CityRow[];
  holes: HoleRow[];
  /** One cell per unit. */
  ground: Uint8Array;
  cols: number;
  rows: number;
  /** The outline in stretches: fences along land borders, shores everywhere else. */
  edges: { fences: Ring[]; shores: Ring[] };
  relief: { x: number; y: number; w: number; h: number; step: number; metres: Float32Array };
  /** Downhill pull per relief node, units per second squared. */
  pullX: Float32Array;
  pullY: Float32Array;
  /** The fences in pieces: x1, y1, x2, y2. */
  fences: Float64Array;
  /** Which pieces are near, per square of BUCKET units. */
  buckets: Int32Array[];
  bucketCols: number;
}

const BUCKET = 16;

/** Fills everything inside the rings (even-odd) with `value`. */
export function fillRings(rings: readonly Ring[], cols: number, rows: number, target: Uint8Array, value: number) {
  const hits: number[][] = Array.from({ length: rows }, () => []);
  for (const ring of rings) {
    const n = ring.length;
    for (let i = 0; i < n; i += 2) {
      let x1 = ring[i], y1 = ring[i + 1], x2 = ring[(i + 2) % n], y2 = ring[(i + 3) % n];
      if (y1 === y2) continue;
      if (y1 > y2) { const x = x1, y = y1; x1 = x2; y1 = y2; x2 = x; y2 = y; }
      const slope = (x2 - x1) / (y2 - y1);
      for (let row = Math.max(0, Math.ceil(y1 - 0.5)); row < rows && row + 0.5 < y2; row++) hits[row].push(x1 + (row + 0.5 - y1) * slope);
    }
  }
  for (let row = 0; row < rows; row++) {
    const line = hits[row].sort((a, b) => a - b);
    for (let i = 0; i + 1 < line.length; i += 2) {
      const from = Math.max(0, Math.ceil(line[i] - 0.5)), to = Math.min(cols - 1, Math.floor(line[i + 1] - 0.5));
      if (to >= from) target.fill(value, row * cols + from, row * cols + to + 1);
    }
  }
}

function blur(values: Float32Array, w: number, h: number, radius: number) {
  const line = new Float32Array(Math.max(w, h));
  const pass = (count: number, length: number, start: (k: number) => number, stride: number) => {
    for (let k = 0; k < count; k++) {
      const base = start(k);
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += values[base + Math.max(0, Math.min(length - 1, i)) * stride];
      for (let i = 0; i < length; i++) {
        line[i] = sum / (2 * radius + 1);
        sum += values[base + Math.min(length - 1, i + radius + 1) * stride] - values[base + Math.max(0, i - radius) * stride];
      }
      for (let i = 0; i < length; i++) values[base + i * stride] = line[i];
    }
  };
  pass(h, w, (k) => k * w, 1);
  pass(w, h, (k) => k, w);
}

function splitOutline(land: readonly Ring[], fence: readonly number[][]) {
  const fences: Ring[] = [], shores: Ring[] = [];
  land.forEach((ring, r) => {
    const n = ring.length / 2, runs = fence[r] ?? [];
    const cut = (from: number, to: number) => Float64Array.from({ length: (to - from + 1) * 2 }, (_, k) => ring[((from + (k >> 1)) % n) * 2 + (k & 1)]);
    if (!runs.length) shores.push(cut(0, n));
    for (let k = 0; k < runs.length; k += 2) {
      fences.push(cut(runs[k], runs[k + 1]));
      const next = k + 2 < runs.length ? runs[k + 2] : runs[0] + n;
      if (next > runs[k + 1]) shores.push(cut(runs[k + 1], next));
    }
  });
  return { fences, shores };
}

/** Distance from a point to the piece between two others. */
function toPiece(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const ex = x2 - x1, ey = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * ex + (y - y1) * ey) / (ex * ex + ey * ey || 1)));
  const dx = x - x1 - ex * t, dy = y - y1 - ey * t;
  return Math.sqrt(dx * dx + dy * dy);
}

export function buildCourse(file: CourseFile): Course {
  const cols = Math.ceil(file.w), rows = Math.ceil(file.h);
  const land = file.land.map(decodeRing), edges = splitOutline(land, file.fence), ground = new Uint8Array(cols * rows);
  fillRings(land, cols, rows, ground, GRASS);
  for (const shore of edges.shores) for (let i = 2; i < shore.length; i += 2) {
    const x1 = shore[i - 2], y1 = shore[i - 1], x2 = shore[i], y2 = shore[i + 1];
    const left = Math.max(0, Math.floor(Math.min(x1, x2) - SAND_WIDTH)), right = Math.min(cols - 1, Math.ceil(Math.max(x1, x2) + SAND_WIDTH));
    const low = Math.max(0, Math.floor(Math.min(y1, y2) - SAND_WIDTH)), high = Math.min(rows - 1, Math.ceil(Math.max(y1, y2) + SAND_WIDTH));
    for (let row = low; row <= high; row++) for (let col = left; col <= right; col++) {
      const cell = row * cols + col;
      if (ground[cell] === GRASS && toPiece(col + 0.5, row + 0.5, x1, y1, x2, y2) <= SAND_WIDTH) ground[cell] = SAND;
    }
  }

  const { x, y, w, h, step, top, data } = file.relief;
  const metres = decodeHeights(data, w, h, top), smooth = Float32Array.from(metres), radius = Math.max(1, Math.round(4 / step));
  for (let pass = 0; pass < 3; pass++) blur(smooth, w, h, radius);
  const pullX = new Float32Array(w * h), pullY = new Float32Array(w * h);
  for (let row = 1; row < h - 1; row++) for (let col = 1; col < w - 1; col++) {
    const i = row * w + col;
    const dx = (smooth[i + 1] - smooth[i - 1]) / (2 * step), dy = (smooth[i + w] - smooth[i - w]) / (2 * step);
    const slope = Math.sqrt(dx * dx + dy * dy);
    if (slope < 0.01) continue;
    const pull = (MAX_SLOPE * FRICTION * slope * slope) / (slope * slope + HALF_SLOPE * HALF_SLOPE);
    pullX[i] = (-dx / slope) * pull;
    pullY[i] = (-dy / slope) * pull;
  }

  const pieces = edges.fences.flatMap((line) => Array.from({ length: line.length / 2 - 1 }, (_, i) => [line[i * 2], line[i * 2 + 1], line[i * 2 + 2], line[i * 2 + 3]]).flat());
  const fences = Float64Array.from(pieces);
  const bucketCols = Math.ceil(cols / BUCKET) + 1, bucketRows = Math.ceil(rows / BUCKET) + 1;
  const lists: number[][] = Array.from({ length: bucketCols * bucketRows }, () => []);
  for (let i = 0; i < fences.length; i += 4) {
    const x0 = Math.floor((Math.min(fences[i], fences[i + 2]) - BALL_R - 1) / BUCKET), x1 = Math.floor((Math.max(fences[i], fences[i + 2]) + BALL_R + 1) / BUCKET);
    const y0 = Math.floor((Math.min(fences[i + 1], fences[i + 3]) - BALL_R - 1) / BUCKET), y1 = Math.floor((Math.max(fences[i + 1], fences[i + 3]) + BALL_R + 1) / BUCKET);
    for (let by = Math.max(0, y0); by <= Math.min(bucketRows - 1, y1); by++) for (let bx = Math.max(0, x0); bx <= Math.min(bucketCols - 1, x1); bx++) lists[by * bucketCols + bx].push(i);
  }
  return {
    id: file.id, w: file.w, h: file.h, km: file.km, view: file.view, land, near: file.near.map(decodeRing), lines: file.lines.map(decodeRing), names: file.names, far: { box: file.far.box, rings: file.far.rings.map((code) => decodeRing(code).map((v) => v * 8)) }, cities: file.cities, holes: file.holes,
    ground, cols, rows, edges, relief: { x, y, w, h, step, metres }, pullX, pullY,
    fences, buckets: lists.map((list) => Int32Array.from(list)), bucketCols,
  };
}

export function groundAt(course: Course, x: number, y: number): number {
  const col = Math.floor(x), row = Math.floor(y);
  return col < 0 || row < 0 || col >= course.cols || row >= course.rows ? WATER : course.ground[row * course.cols + col];
}

export function heightAt(course: Course, x: number, y: number): number {
  const { relief } = course, u = (x - relief.x) / relief.step, v = (y - relief.y) / relief.step;
  const col = Math.max(0, Math.min(relief.w - 2, Math.floor(u))), row = Math.max(0, Math.min(relief.h - 2, Math.floor(v))), i = row * relief.w + col;
  const fx = Math.max(0, Math.min(1, u - col)), fy = Math.max(0, Math.min(1, v - row)), m = relief.metres;
  return (m[i] * (1 - fx) + m[i + 1] * fx) * (1 - fy) + (m[i + relief.w] * (1 - fx) + m[i + relief.w + 1] * fx) * fy;
}

// ── The ball ──────────────────────────────────────────────────────────

export interface Ball { x: number; y: number; vx: number; vy: number }
export interface Point { x: number; y: number }

export type StepResult = "roll" | "bounce" | "rest" | "water" | "cup";

/** Speed at the start of a stroke that rolls `range` units on flat ground. */
export const speedFor = (range: number) => Math.sqrt(2 * FRICTION * Math.max(0, range));

export function strike(from: Point, dirX: number, dirY: number, range: number): Ball {
  const length = Math.sqrt(dirX * dirX + dirY * dirY) || 1, speed = speedFor(Math.min(MAX_RANGE, range));
  return { x: from.x, y: from.y, vx: (dirX / length) * speed, vy: (dirY / length) * speed };
}

/** Moves the ball by one fixed step. */
export function advance(course: Course, ball: Ball, cup: Point | null): StepResult {
  const { relief } = course;
  let speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed < REST_SPEED) { ball.vx = 0; ball.vy = 0; return "rest"; }

  const u = (ball.x - relief.x) / relief.step, v = (ball.y - relief.y) / relief.step;
  const col = Math.floor(u), row = Math.floor(v);
  let ax = 0, ay = 0;
  if (col >= 0 && row >= 0 && col < relief.w - 1 && row < relief.h - 1) {
    const fx = u - col, fy = v - row, i = row * relief.w + col, j = i + relief.w;
    const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    ax = course.pullX[i] * a + course.pullX[i + 1] * b + course.pullX[j] * c + course.pullX[j + 1] * d;
    ay = course.pullY[i] * a + course.pullY[i + 1] * b + course.pullY[j] * c + course.pullY[j + 1] * d;
  }
  const grip = groundAt(course, ball.x, ball.y) === SAND ? FRICTION * SAND_FRICTION : FRICTION;
  ball.vx += (ax - (grip * ball.vx) / speed) * STEP;
  ball.vy += (ay - (grip * ball.vy) / speed) * STEP;
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;

  // Fences: push the ball out and turn the speed towards the fence around.
  let bounced = false;
  const bucket = course.buckets[Math.floor(ball.y / BUCKET) * course.bucketCols + Math.floor(ball.x / BUCKET)];
  if (bucket) for (let pass = 0; pass < 2; pass++) {
    let deepest = BALL_R, nx = 0, ny = 0;
    for (let k = 0; k < bucket.length; k++) {
      const i = bucket[k], x1 = course.fences[i], y1 = course.fences[i + 1], ex = course.fences[i + 2] - x1, ey = course.fences[i + 3] - y1;
      const t = Math.max(0, Math.min(1, ((ball.x - x1) * ex + (ball.y - y1) * ey) / (ex * ex + ey * ey || 1)));
      const dx = ball.x - x1 - ex * t, dy = ball.y - y1 - ey * t, distance = Math.sqrt(dx * dx + dy * dy);
      if (distance < deepest) { deepest = distance; const n = distance || 1; nx = dx / n; ny = dy / n; }
    }
    if (deepest >= BALL_R) break;
    ball.x += nx * (BALL_R - deepest);
    ball.y += ny * (BALL_R - deepest);
    const into = ball.vx * nx + ball.vy * ny;
    if (into < 0) {
      // Seven tenths come back, sliding along the fence costs a little.
      ball.vx = (ball.vx - into * nx) * 0.97 - into * nx * 0.7;
      ball.vy = (ball.vy - into * ny) * 0.97 - into * ny * 0.7;
      if (into < -12) bounced = true;
    }
  }

  speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (cup && speed < CAPTURE_SPEED) {
    const dx = cup.x - ball.x, dy = cup.y - ball.y;
    if (dx * dx + dy * dy < CUP_R * CUP_R) { ball.vx = 0; ball.vy = 0; return "cup"; }
  }
  if (groundAt(course, ball.x, ball.y) === WATER) { ball.vx = 0; ball.vy = 0; return "water"; }
  return bounced ? "bounce" : "roll";
}

export interface Roll extends Point { end: "rest" | "water" | "cup"; bounces: number; steps: number; /** x, y every few steps. */ path: number[] }

/** Plays a whole stroke at once: for the preview, the bot and the tests. */
export function roll(course: Course, start: Ball, cup: Point | null, { maxSteps = MAX_STEPS, every = 0 }: { maxSteps?: number; every?: number } = {}): Roll {
  const ball = { ...start }, path: number[] = every ? [ball.x, ball.y] : [];
  let bounces = 0;
  for (let steps = 1; steps <= maxSteps; steps++) {
    const result = advance(course, ball, cup);
    if (every && steps % every === 0) path.push(ball.x, ball.y);
    if (result === "bounce") bounces++;
    else if (result !== "roll") return { x: ball.x, y: ball.y, end: result, bounces, steps, path };
  }
  return { x: ball.x, y: ball.y, end: "rest", bounces, steps: maxSteps, path };
}

/** Room around a spot up to the next shore or fence; negative in the water. */
export function clearance(course: Course, x: number, y: number): number {
  if (groundAt(course, x, y) === WATER) return -1;
  let best = Infinity;
  for (const lines of [course.edges.fences, course.edges.shores]) for (const line of lines) for (let i = 2; i < line.length; i += 2) best = Math.min(best, toPiece(x, y, line[i - 2], line[i - 1], line[i], line[i + 1]));
  return best;
}
