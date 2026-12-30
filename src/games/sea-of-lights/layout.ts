import { geoAzimuthalEqualArea, geoPath, type GeoProjection } from "d3-geo";
import { borderLine, countryShape, lakeShapes, lampsOf, landShape } from "./atlas";
import type { Board } from "./boards";

export type Point = [number, number];
/** Left, top, right, bottom. */
export type Box = readonly [number, number, number, number];

export interface Spot {
  code: string;
  /** Outline in pixels, cut a little outside the picture. */
  rings: Point[][];
  lamp: Point;
  /** From the lamp to the nearest edge of the country. */
  room: number;
  /** From the lamp to the farthest corner in the picture. */
  reach: number;
}
export interface Border { a: number; b: number; lines: Point[][] }
export interface Layout {
  width: number;
  height: number;
  /** Where the board has to stay clear of question and buttons. */
  free: Box;
  spots: Spot[];
  borders: Border[];
  land: Point[][];
  lakes: Point[][];
  /** Width of a lamp. */
  lamp: number;
  /** Size of the names. */
  text: number;
}

/** Drawn this far beyond the edge, so that no line runs along it. */
const BLEED = 16;
/** Half a finger: this close to the lamp of a small country, the tap is meant for it. */
export const GRIP = 22;
/** From the sea, the nearest coast up to here counts. */
const SHORE = 44;

export function projectBoard(board: Board, width: number, height: number, free: Box): GeoProjection {
  const [west, south, east, north] = board.frame, edge: Point[] = [];
  for (let i = 0; i <= 8; i++) { const k = i / 8; edge.push([west + (east - west) * k, south], [west + (east - west) * k, north], [west, south + (north - south) * k], [east, south + (north - south) * k]); }
  return geoAzimuthalEqualArea().rotate([-(west + east) / 2, -(south + north) / 2]).precision(0)
    .fitExtent([[free[0], free[1]], [free[2], free[3]]], { type: "MultiPoint", coordinates: edge })
    .clipExtent([[-BLEED, -BLEED], [width + BLEED, height + BLEED]]);
}

/** Lines of a shape in pixels, as d3 would draw them. */
function trace(projection: GeoProjection, shape: GeoJSON.Geometry): Point[][] {
  const lines: Point[][] = [];
  const pen = { beginPath() {}, arc() {}, closePath() {}, moveTo(x: number, y: number) { lines.push([[x, y]]); }, lineTo(x: number, y: number) { lines[lines.length - 1].push([x, y]); } };
  geoPath(projection, pen as unknown as CanvasRenderingContext2D)(shape);
  return lines.filter((line) => line.length > 1);
}

export function inside(rings: readonly Point[][], x: number, y: number): boolean {
  let odd = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}

/** Distance from a point to the nearest line. */
export function distanceTo(lines: readonly Point[][], x: number, y: number, closed = true): number {
  let best = Infinity;
  for (const line of lines) for (let i = closed ? 0 : 1, j = closed ? line.length - 1 : 0; i < line.length; j = i++) {
    const [ax, ay] = line[j], dx = line[i][0] - ax, dy = line[i][1] - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
  }
  return Math.sqrt(best);
}

const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function layoutBoard(board: Board, width: number, height: number, free: Box): Layout {
  const projection = projectBoard(board, width, height, free), places = lampsOf(board);
  const spots = board.codes.map((code, index): Spot => {
    const rings = trace(projection, countryShape(code)), lamp = projection(places[index]) as Point;
    const seen = rings.flat().map((point): Point => [Math.max(0, Math.min(width, point[0])), Math.max(0, Math.min(height, point[1]))]);
    return { code, rings, lamp, room: distanceTo(rings, ...lamp), reach: seen.reduce((most, point) => Math.max(most, apart(point, lamp)), 0) };
  });
  const borders = spots.flatMap((spot, a) => spots.slice(a + 1).flatMap((other, k): Border[] => {
    const lines = trace(projection, borderLine(spot.code, other.code));
    return lines.length ? [{ a, b: a + 1 + k, lines }] : [];
  }));
  const spacing = Math.min(...spots.flatMap((spot, a) => spots.slice(a + 1).map((other) => apart(spot.lamp, other.lamp))));
  const room = Math.min(free[2] - free[0], free[3] - free[1]), lamp = Math.max(24, Math.min(spacing * 0.66, room * 0.1, 70));
  return { width, height, free, lamp, text: Math.max(12.5, Math.min(17.5, room * 0.026)), spots, borders, land: landShape().flatMap((shape) => trace(projection, shape)), lakes: lakeShapes().flatMap((shape) => trace(projection, shape)) };
}

/** The country meant by a tap: its lamp, its name, its land, or from the sea the nearest coast. A small one wins over the large ones around it. */
export function hit({ spots, lamp }: Layout, x: number, y: number, names: readonly { index: number; box: Box }[] = []): number | null {
  const nearest = (far: (spot: Spot) => number) => spots.reduce<{ index: number; far: number }>((best, spot, index) => { const own = far(spot); return own < best.far ? { index, far: own } : best; }, { index: -1, far: Infinity });
  const close = nearest((spot) => apart(spot.lamp, [x, y]));
  if (close.far <= Math.max(13, lamp * 0.55)) return close.index;
  const name = names.find(({ box }) => x > box[0] && x < box[2] && y > box[1] && y < box[3]);
  if (name) return name.index;
  const over = spots.findIndex((spot) => inside(spot.rings, x, y));
  if (over >= 0 && spots[over].room < GRIP) return over;
  const small = nearest((spot) => (spot.room < GRIP ? apart(spot.lamp, [x, y]) : Infinity));
  if (small.far <= GRIP) return small.index;
  if (over >= 0) return over;
  const coast = nearest((spot) => Math.min(distanceTo(spot.rings, x, y), apart(spot.lamp, [x, y])));
  return coast.far <= SHORE ? coast.index : null;
}

/** The order in which a change runs through the map: from the tapped country outwards. */
export function cascade({ spots }: Pick<Layout, "spots">, origin: number | null, changed: readonly number[]): number[] {
  if (origin === null) return [...changed];
  const far = (index: number) => apart(spots[index].lamp, spots[origin].lamp);
  return [...changed].sort((a, b) => far(a) - far(b));
}

/** Arrow keys: the neighbour in this direction, or any country there if none is. */
export function toward({ spots }: Layout, from: number, [dx, dy]: Point, neighbours: readonly number[]): number | null {
  const here = spots[from].lamp;
  const pick = (list: readonly number[], narrow: number) => list.reduce<{ index: number | null; cost: number }>((best, index) => {
    if (index === from) return best;
    const far = apart(here, spots[index].lamp), straight = ((spots[index].lamp[0] - here[0]) * dx + (spots[index].lamp[1] - here[1]) * dy) / far;
    const cost = far * (2.2 - straight);
    return straight > narrow && cost < best.cost ? { index, cost } : best;
  }, { index: null, cost: Infinity }).index;
  return pick(neighbours, 0.42) ?? pick([...spots.keys()], 0.6) ?? pick(neighbours, 0.05);
}

/** The way the Tab key goes: in rows from the upper left. */
export function readingOrder({ spots, height }: Pick<Layout, "spots" | "height">): number[] {
  const row = height * 0.13, left = [...spots.keys()].sort((a, b) => spots[a].lamp[1] - spots[b].lamp[1]), order: number[] = [];
  while (left.length) {
    const top = spots[left[0]].lamp[1], line = left.filter((index) => spots[index].lamp[1] < top + row).sort((a, b) => spots[a].lamp[0] - spots[b].lamp[0]);
    order.push(...line);
    for (const index of line) left.splice(left.indexOf(index), 1);
  }
  return order;
}
