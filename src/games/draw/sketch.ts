import type { Point } from "@/lib/draw-score";

/**
 * Pencil and paper: what a player draws in any number of strokes becomes one
 * line around the country, and the finished shape is compared with the map.
 */

/** The sheet is a square of this many units on every screen. */
export const SHEET = 360;

export type Box = readonly [Point, Point];
/** One line around the country, closed or still open. */
export interface Sketch { points: readonly Point[]; closed: boolean }
export const BLANK: Sketch = { points: [], closed: false };

/** Distance between two stored points; anything longer joins two strokes. */
const STEP = 4;
const JUMP = STEP * 2;
/** A stroke that starts and ends this close to a finished shape corrects it. */
const REACH = 24;
/** While the shape is open, it has to start and end on the line itself: the other coast of a narrow country is near, too. */
const ON_LINE = 9;
/** Ends this close to each other close the shape. */
const GAP = 18;
const MIN_LOOP = 100;
/** So many steps of the line may stick out where the loop closes. */
const STICKS_OUT = 8;

const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (points: readonly Point[]) => points.reduce((sum, point, i) => (i ? sum + apart(point, points[i - 1]) : 0), 0);

export function boxOf(points: readonly Point[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [[x0, y0], [x1, y1]];
}

/** The same line with points at equal distances. */
export function resample(points: readonly Point[], step = STEP): Point[] {
  if (points.length < 2) return [...points];
  const out: Point[] = [points[0]];
  let left = step;
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1];
    let gap = apart(from, points[i]);
    while (gap >= left) {
      const t = left / gap;
      from = [from[0] + (points[i][0] - from[0]) * t, from[1] + (points[i][1] - from[1]) * t];
      out.push(from);
      gap -= left;
      left = step;
    }
    left -= gap;
  }
  const end = points[points.length - 1];
  if (apart(out[out.length - 1], end) > step / 4) out.push(end);
  return out;
}

function nearest(points: readonly Point[], to: Point): { index: number; distance: number } {
  let index = 0, distance = Infinity;
  points.forEach((point, i) => { const d = apart(point, to); if (d < distance) { distance = d; index = i; } });
  return { index, distance };
}

/** How far a part of the line lies from the stroke that might replace it. */
function awayFrom(part: readonly Point[], stroke: readonly Point[]): number {
  if (!part.length) return 0;
  const every = Math.max(1, Math.floor(part.length / 24));
  let sum = 0, count = 0;
  for (let i = 0; i < part.length; i += every) { sum += nearest(stroke, part[i]).distance; count++; }
  return sum / count;
}

/** Lets a closed shape begin at its widest gap, where someone may want to go on. */
function fromSeam(points: readonly Point[]): Point[] {
  const gaps = points.map((point, i) => apart(point, points[(i + 1) % points.length])), at = gaps.indexOf(Math.max(...gaps)) + 1;
  return [...points.slice(at), ...points.slice(0, at)];
}

/** The direction of the line around a point, over a stretch that is longer than any bay. */
function heading(points: readonly Point[], index: number): Point {
  const from = points[Math.max(0, index - 5)], to = points[Math.min(points.length - 1, index + 5)];
  return [to[0] - from[0], to[1] - from[1]];
}

/** Closes the line where its beginning and its end meet, and cuts off what sticks out there. */
function settle(points: readonly Point[]): Sketch {
  const count = points.length;
  // Two strokes along both sides of a narrow country meet at one end, but the shape is not finished.
  if (lengthOf(points) < MIN_LOOP || count < 12 || points.some((point, i) => i > 0 && apart(point, points[i - 1]) > GAP)) return { points, closed: false };
  if (apart(points[0], points[count - 1]) <= GAP) return { points: fromSeam(points), closed: true };
  const reach = Math.min(STICKS_OUT, Math.floor(count * 0.2));
  let from = 0, to = count - 1, best = Infinity;
  for (let a = 0; a <= reach; a++) for (let b = count - 1; b >= count - 1 - reach + a; b--) {
    const d = apart(points[a], points[b]) + (a + count - 1 - b) * 0.05;
    if (d >= best) continue;
    // Someone who has gone all the way round moves on along the beginning. Lines in opposite directions are two coasts.
    const [ax, ay] = heading(points, a), [bx, by] = heading(points, b);
    if (ax * bx + ay * by > 0) { best = d; from = a; to = b; }
  }
  return best <= GAP ? { points: fromSeam(points.slice(from, to + 1)), closed: true } : { points, closed: false };
}

const backwards = (points: readonly Point[]) => [...points].reverse();

/** The order and the directions in which the strokes go once around with the shortest bridges between them. */
function arrange(strokes: readonly Point[][]): Point[] {
  const [first, ...others] = strokes;
  // Nobody needs more than a few strokes at a time; joined ones count as one.
  if (others.length > 5) return arrange([strokes.slice(0, -1).flat(), strokes[strokes.length - 1]]);
  let best = Infinity, order: Point[][] = [first];
  const visit = (chain: Point[][], left: Point[][], sum: number) => {
    if (sum >= best) return;
    const last = chain[chain.length - 1], end = last[last.length - 1];
    if (!left.length) {
      const total = sum + apart(end, first[0]);
      if (total < best) { best = total; order = chain; }
      return;
    }
    left.forEach((stroke, i) => {
      const rest = left.filter((_, other) => other !== i);
      for (const way of [stroke, backwards(stroke)]) visit([...chain, way], rest, sum + apart(end, way[0]));
    });
  };
  visit([first], others, 0);
  return order.flat();
}

/** The part of an open line that a stroke draws again, starting and ending right on it. */
function redrawn(run: readonly Point[], stroke: readonly Point[]): Point[] | null {
  const ends = [stroke[0], stroke[stroke.length - 1]], [a, b] = ends.map((end) => nearest(run, end));
  // From one end of the line it goes on instead.
  if (Math.max(a.distance, b.distance) > ON_LINE || ends.some((end) => Math.min(apart(end, run[0]), apart(end, run[run.length - 1])) < ON_LINE)) return null;
  const [from, to, line] = a.index <= b.index ? [a.index, b.index, stroke] : [b.index, a.index, backwards(stroke)];
  if (from < 3 || to > run.length - 4 || awayFrom(run.slice(from, to + 1), stroke) > Math.max(30, lengthOf(stroke) * 0.35)) return null;
  return [...run.slice(0, from), ...line, ...run.slice(to + 1)];
}

/**
 * Adds a stroke. It takes its place between the strokes that are there, in
 * either direction; drawn over the line, it replaces that part. Away from a
 * finished shape, a whole new outline takes over and a short stroke is ignored.
 */
export function addStroke(sketch: Sketch, raw: readonly Point[]): Sketch {
  const { points, closed } = sketch, stroke = resample(raw);
  if (!points.length) return settle(stroke);
  if (!closed) {
    const { strokes } = partsOf(sketch);
    for (const [i, run] of strokes.entries()) {
      const again = redrawn(run, stroke);
      if (again) return settle(strokes.flatMap((entry, j) => (i === j ? again : entry)));
    }
    return settle(arrange([...strokes, stroke]));
  }
  const a = nearest(points, stroke[0]), b = nearest(points, stroke[stroke.length - 1]);
  if (Math.max(a.distance, b.distance) > REACH) {
    // The two coasts of a narrow country close the shape too early: going on from there opens it again.
    const seam = Math.min(...[stroke[0], stroke[stroke.length - 1]].flatMap((end) => [apart(end, points[0]), apart(end, points[points.length - 1])]));
    const fresh = settle(stroke), long = lengthOf(stroke) > lengthOf(points) * 0.4;
    if (long && fresh.closed) return fresh;
    return long || (seam <= GAP && lengthOf(stroke) > GAP * 2) ? settle(arrange([[...points], stroke])) : sketch;
  }
  const between = (from: number, to: number) => (from <= to ? points.slice(from, to + 1) : [...points.slice(from), ...points.slice(0, to + 1)]);
  const there = between(a.index, b.index), back = between(b.index, a.index);
  return { closed, points: awayFrom(there, stroke) <= awayFrom(back, stroke) ? [...stroke, ...back.slice(1, -1)] : [...there.slice(1, -1), ...backwards(stroke)] };
}

/** The strokes as drawn, and the gaps the game bridges with straight lines. */
export function partsOf({ points, closed }: Sketch): { strokes: Point[][]; bridges: [Point, Point][] } {
  const strokes: Point[][] = [], bridges: [Point, Point][] = [];
  points.forEach((point, i) => {
    if (i && apart(points[i - 1], point) <= JUMP) strokes[strokes.length - 1].push(point);
    else { if (i) bridges.push([points[i - 1], point]); strokes.push([point]); }
  });
  if (points.length > 2) bridges.push([points[points.length - 1], points[0]]);
  return { strokes, bridges: closed ? bridges.filter(([a, b]) => apart(a, b) > GAP) : bridges };
}

const tenth = (value: number) => Math.round(value * 10) / 10;
const at = ([x, y]: Point) => `${tenth(x)},${tenth(y)}`;
const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Soft curves through the points. */
const curve = (points: readonly Point[]) => points.slice(1, -1).map((point, i) => `Q${at(point)} ${at(middle(point, points[i + 2]))}`).join("") + `L${at(points[points.length - 1])}`;

export const shapePath = (points: readonly Point[]) => (points.length < 3 ? "" : `M${at(points[0])}${curve([...points, points[0]])}Z`);

/** The outline of a pen line that starts and ends in a point. */
export function penPath(points: readonly Point[], width = 4.4): string {
  if (points.length < 2) return "";
  const total = lengthOf(points), left: Point[] = [], right: Point[] = [];
  let done = 0;
  points.forEach((point, i) => {
    if (i) done += apart(points[i - 1], point);
    const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
    const dx = after[0] - before[0], dy = after[1] - before[1], length = Math.hypot(dx, dy) || 1;
    const half = (width / 2) * Math.min(1, 0.32 + (0.68 * Math.min(done, total - done)) / 15);
    left.push([point[0] - (dy / length) * half, point[1] + (dx / length) * half]);
    right.push([point[0] + (dy / length) * half, point[1] - (dx / length) * half]);
  });
  const back = backwards(right);
  return `M${at(left[0])}${curve(left)}L${at(back[0])}${curve(back)}Z`;
}

/** Scale and shift that lay the sketch over the country, both filling the same square. This is how the score compares them. */
export function fitOnto(target: Box, sketch: Box): { scale: number; x: number; y: number } {
  const span = ([[x0, y0], [x1, y1]]: Box) => Math.max(1, x1 - x0, y1 - y0);
  const scale = span(target) / span(sketch);
  return {
    scale,
    x: (target[0][0] + target[1][0]) / 2 - ((sketch[0][0] + sketch[1][0]) / 2) * scale,
    y: (target[0][1] + target[1][1]) / 2 - ((sketch[0][1] + sketch[1][1]) / 2) * scale,
  };
}

const CELLS = 96;

/** Which cells of a square the shape covers, after it was fitted into that square. */
function cellsOf(points: readonly Point[]): Uint8Array {
  const [[x0, y0], [x1, y1]] = boxOf(points), scale = CELLS / Math.max(1e-6, x1 - x0, y1 - y0);
  const dx = (CELLS - (x1 - x0) * scale) / 2 - x0 * scale, dy = (CELLS - (y1 - y0) * scale) / 2 - y0 * scale;
  const placed = points.map(([x, y]): Point => [x * scale + dx, y * scale + dy]);
  const cells = new Uint8Array(CELLS * CELLS);
  for (let row = 0; row < CELLS; row++) {
    const y = row + 0.5, crossings: [number, number][] = [];
    for (let i = 0, j = placed.length - 1; i < placed.length; j = i++) {
      const [ax, ay] = placed[j], [bx, by] = placed[i];
      if (ay <= y === by <= y) continue;
      crossings.push([ax + ((y - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
    }
    crossings.sort((p, q) => p[0] - q[0]);
    let winding = 0;
    crossings.forEach(([x, turn], i) => {
      winding += turn;
      if (winding && i + 1 < crossings.length) for (let column = Math.max(0, Math.ceil(x - 0.5)); column < CELLS && column + 0.5 < crossings[i + 1][0]; column++) cells[row * CELLS + column] = 1;
    });
  }
  return cells;
}

/** Common part of both shapes in relation to everything they cover together, 0 to 1. The same measure as the score, without a canvas. */
export function overlapOf(target: readonly Point[], sketch: readonly Point[]): number {
  const a = cellsOf(target), b = cellsOf(sketch);
  let both = 0, any = 0;
  a.forEach((cell, i) => { if (cell || b[i]) any++; if (cell && b[i]) both++; });
  return any ? both / any : 0;
}

/** Eight directions, clockwise from the north. */
export type Direction = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface Remark { shape?: "narrow" | "wide"; missing?: Direction; extra?: Direction }

const RATIO_OFF = 1.24;
/** Share of the country's area that is worth a remark. */
const WORTH = 0.04;

/** The largest connected patch where only one of the two shapes is, thin slivers aside. */
function largestPatch(inThis: Uint8Array, notThat: Uint8Array): { size: number; x: number; y: number } {
  const only = (i: number) => !!inThis[i] && !notThat[i];
  const solid = new Uint8Array(CELLS * CELLS);
  for (let row = 1; row < CELLS - 1; row++) for (let column = 1; column < CELLS - 1; column++) {
    const i = row * CELLS + column;
    if (only(i) && only(i - 1) && only(i + 1) && only(i - CELLS) && only(i + CELLS)) solid[i] = 1;
  }
  let best = { size: 0, x: 0, y: 0 };
  for (let start = 0; start < solid.length; start++) {
    if (solid[start] !== 1) continue;
    let size = 0, x = 0, y = 0;
    const open = [start];
    solid[start] = 2;
    while (open.length) {
      const i = open.pop()!;
      size++; x += i % CELLS; y += Math.floor(i / CELLS);
      for (const next of [i - 1, i + 1, i - CELLS, i + CELLS]) if (solid[next] === 1) { solid[next] = 2; open.push(next); }
    }
    if (size > best.size) best = { size, x: x / size, y: y / size };
  }
  return best;
}

/** What was off, as far as it can be said for certain. */
export function remarkOn(target: readonly Point[], sketch: readonly Point[]): Remark {
  if (target.length < 3 || sketch.length < 3) return {};
  const [[tx0, ty0], [tx1, ty1]] = boxOf(target), [[sx0, sy0], [sx1, sy1]] = boxOf(sketch);
  const width = Math.max(1, tx1 - tx0), height = Math.max(1, ty1 - ty0);
  const off = (Math.max(1, sx1 - sx0) / Math.max(1, sy1 - sy0)) / (width / height);
  if (off > RATIO_OFF) return { shape: "wide" };
  if (off < 1 / RATIO_OFF) return { shape: "narrow" };
  const real = cellsOf(target), drawn = cellsOf(sketch);
  let area = 0, cx = 0, cy = 0;
  real.forEach((cell, i) => { if (cell) { area++; cx += i % CELLS; cy += Math.floor(i / CELLS); } });
  if (!area) return {};
  cx /= area; cy /= area;
  const halfX = (width / Math.max(width, height)) * (CELLS / 2), halfY = (height / Math.max(width, height)) * (CELLS / 2);
  const direction = ({ size, x, y }: { size: number; x: number; y: number }): Direction | undefined => {
    const dx = (x - cx) / halfX, dy = (y - cy) / halfY;
    if (size < area * WORTH || Math.hypot(dx, dy) < 0.3) return undefined;
    return ((Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8) as Direction;
  };
  const missing = direction(largestPatch(real, drawn)), extra = direction(largestPatch(drawn, real));
  return { ...(missing === undefined ? {} : { missing }), ...(extra === undefined ? {} : { extra }) };
}

/** Squares of the paper: a round number of kilometres, about a sixth of the sheet. */
export function paperScale(kmPerUnit: number): { km: number; size: number } {
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  const km = steps.findLast((step) => step / kmPerUnit <= 78) ?? steps[0];
  return { km, size: km / kmPerUnit };
}
