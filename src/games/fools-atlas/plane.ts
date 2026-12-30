/** Plane geometry in the pixels of a page. */
export type Point = readonly [number, number];
export type Ring = readonly Point[];
/** Left, top, right, bottom. */
export type Box = readonly [number, number, number, number];

/** An affine map: x' = a x + c y + e, y' = b x + d y + f, as in SVG's matrix(). */
export interface Turn { a: number; b: number; c: number; d: number; e: number; f: number }

export const STILL: Turn = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** Scales and turns about a pivot, then moves. */
export function turnAbout([px, py]: Point, { sx = 1, sy = sx, angle = 0, dx = 0, dy = 0 }: { sx?: number; sy?: number; angle?: number; dx?: number; dy?: number }): Turn {
  const cos = Math.cos((angle * Math.PI) / 180), sin = Math.sin((angle * Math.PI) / 180);
  const a = cos * sx, b = sin * sx, c = -sin * sy, d = cos * sy;
  return { a, b, c, d, e: px + dx - a * px - c * py, f: py + dy - b * px - d * py };
}

export const apply = ({ a, b, c, d, e, f }: Turn, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];

export const matrix = ({ a, b, c, d, e, f }: Turn) => `matrix(${[a, b, c, d, e, f].map((n) => +n.toFixed(4)).join(" ")})`;

export function boxOf(rings: readonly Ring[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings) for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

export const grow = ([x0, y0, x1, y1]: Box, by: number): Box => [x0 - by, y0 - by, x1 + by, y1 + by];
export const middle = ([x0, y0, x1, y1]: Box): Point => [(x0 + x1) / 2, (y0 + y1) / 2];
export const boxAt = ([x, y]: Point, width: number, height: number): Box => [x - width / 2, y - height / 2, x + width / 2, y + height / 2];
export const clash = (p: Box, q: Box) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
export const within = (inner: Box, outer: Box) => inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];

/** Distance from a point to a box, 0 inside. */
export function boxDistance([x, y]: Point, [x0, y0, x1, y1]: Box): number {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
}

export function ringArea(ring: Ring): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return sum / 2;
}

export function ringCentre(ring: Ring): Point {
  let area = 0, x = 0, y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    area += cross; x += (ring[j][0] + ring[i][0]) * cross; y += (ring[j][1] + ring[i][1]) * cross;
  }
  return Math.abs(area) < 1e-6 ? middle(boxOf([ring])) : [x / 3 / area, y / 3 / area];
}

/** Even-odd rule, so holes count as outside. */
export function inside(rings: readonly Ring[], [x, y]: Point): boolean {
  let odd = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}

/** Square of the distance from a point to a straight piece of a line. */
function squareTo([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
  const t = length ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length)) : 0, across = x - ax - t * dx, down = y - ay - t * dy;
  return across * across + down * down;
}

/** The point of an outline that lies nearest. */
export function nearestOn(rings: readonly Ring[], point: Point): Point {
  let best: Point = point, least = Infinity;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], dx = ring[i][0] - ax, dy = ring[i][1] - ay, length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, ((point[0] - ax) * dx + (point[1] - ay) * dy) / length)) : 0, at: Point = [ax + t * dx, ay + t * dy], gap = Math.hypot(point[0] - at[0], point[1] - at[1]);
    if (gap < least) { least = gap; best = at; }
  }
  return best;
}

/** Distance to an open line. */
export function lineDistance(line: Ring, point: Point): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, squareTo(point, line[i - 1], line[i]));
  return Math.sqrt(best);
}

/** Distance to an area, 0 inside. */
export function areaDistance(rings: readonly Ring[], point: Point): number {
  if (inside(rings, point)) return 0;
  let best = Infinity;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) best = Math.min(best, squareTo(point, ring[j], ring[i]));
  return Math.sqrt(best);
}

const n = (value: number) => +value.toFixed(1);
export const drawRings = (rings: readonly Ring[]) => rings.map((ring) => `M${ring.map(([x, y]) => `${n(x)},${n(y)}`).join("L")}Z`).join("");
export const drawLine = (line: Ring) => (line.length < 2 ? "" : `M${line.map(([x, y]) => `${n(x)},${n(y)}`).join("L")}`);
