import { BENDS, TALL, WIDE, type MapLayout } from "./map-data";
import { LINES, STATIONS, type StationId } from "./network";

/** Where everything lies in a frame of a given size. */

export type Point = readonly [x: number, y: number];
export interface MapView {
  layout: MapLayout;
  width: number; height: number;
  left: number; top: number;
  sx: number; sy: number;
  /** Scale of everything that is not land: letters, coins, rails, the train. */
  ui: number;
}

/** The map may be stretched a little to fill its frame; nobody sees it, and the cities get more room. */
const STRETCH = 1.17;
const LARGEST_SIGNS = 1.5;

export function fitMap(width: number, height: number): MapView {
  const layout = width > height * 1.12 ? WIDE : TALL, wide = width / layout.width, high = height / layout.height, scale = Math.min(wide, high);
  const sx = Math.min(wide, scale * STRETCH), sy = Math.min(high, scale * STRETCH);
  return {
    layout, width, height, sx, sy,
    left: (width - layout.width * sx) / 2, top: (height - layout.height * sy) * 0.45,
    ui: Math.min(LARGEST_SIGNS, Math.max(1, Math.min(sx, sy))),
  };
}

export const place = (view: MapView, [x, y]: readonly number[]): Point => [view.left + x * view.sx, view.top + y * view.sy];
export const spot = (view: MapView, id: StationId): Point => place(view, view.layout.stations[id]);
/** Middle of the name of a station. */
export function nameSpot(view: MapView, id: StationId): Point {
  const [x, y] = spot(view, id), [dx, dy] = view.layout.names[id];
  return [x + dx * view.ui, y + dy * view.ui];
}

const STEPS = 28;
/** Points along a railway line, from its first station to its second. */
export function linePoints(view: MapView, index: number): Point[] {
  const [a, b] = LINES[index], [ax, ay] = view.layout.stations[a], [bx, by] = view.layout.stations[b], bend = BENDS[index] * 2;
  const cx = (ax + bx) / 2 - (by - ay) * bend, cy = (ay + by) / 2 + (bx - ax) * bend;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS, u = 1 - t;
    return place(view, [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by]);
  });
}

const LINE_OF = new Map<string, { index: number; back: boolean }>();
LINES.forEach(([a, b], index) => { LINE_OF.set(`${a}-${b}`, { index, back: false }); LINE_OF.set(`${b}-${a}`, { index, back: true }); });
export const lineIndex = (a: StationId, b: StationId): number => LINE_OF.get(`${a}-${b}`)!.index;
/** The same line in the direction of travel. */
export function trackPoints(view: MapView, from: StationId, to: StationId): Point[] {
  const { index, back } = LINE_OF.get(`${from}-${to}`)!, points = linePoints(view, index);
  return back ? points.reverse() : points;
}

/** Rails end before the coin of a station. One gold piece on them stands for half an hour. */
export function railOf(view: MapView, index: number): { points: Point[]; piece: number; gap: number } {
  const halves = LINES[index][2], points = cut(linePoints(view, index), 10.5 * view.ui), period = lengthOf(points) / halves, piece = period * (halves > 12 ? 0.6 : 0.72);
  return { points, piece, gap: period - piece };
}
/** A line without its ends. */
function cut(points: readonly Point[], pad: number): Point[] {
  const end = lengthOf(points) - pad, kept: Point[] = [];
  let passed = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], step = Math.hypot(bx - ax, by - ay), next = passed + step;
    const at = (edge: number): Point => [ax + ((bx - ax) * (edge - passed)) / step, ay + ((by - ay) * (edge - passed)) / step];
    if (passed < pad && next >= pad) kept.push(at(pad));
    if (next > pad && next < end) kept.push(points[i]);
    if (passed < end && next >= end) kept.push(at(end));
    passed = next;
  }
  return kept;
}

export function lengthOf(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return sum;
}

export const toPath = (points: readonly Point[]): string => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/** The nearest station to a finger, if one is near enough to be meant. */
export function pickStation(view: MapView, x: number, y: number, reach = 36): StationId | null {
  let best: StationId | null = null, least = reach * Math.max(1, view.ui);
  for (const { id } of STATIONS) {
    const [sx, sy] = spot(view, id), far = Math.hypot(sx - x, sy - y);
    if (far < least) { least = far; best = id; }
  }
  return best;
}

/** A free place beside a station for a small sign: it covers no name and no other station. */
export function signSpot(view: MapView, id: StationId): Point {
  const [x, y] = spot(view, id), { ui } = view, far = 17 * ui;
  let best: Point = [x + far, y], most = -Infinity;
  for (let i = 0; i < 12; i++) {
    const at: Point = [x + Math.cos((i / 6) * Math.PI) * far, y + Math.sin((i / 6) * Math.PI) * far];
    let free = Math.min(at[0], at[1], view.width - at[0], view.height - at[1]) - 9 * ui;
    for (const other of STATIONS) {
      const [nx, ny] = nameSpot(view, other.id), wide = other.name.en.length * 3.1 * ui, [sx, sy] = spot(view, other.id);
      free = Math.min(free, Math.hypot(Math.max(0, Math.abs(at[0] - nx) - wide), Math.max(0, Math.abs(at[1] - ny) - 6 * ui)), other.id === id ? Infinity : Math.hypot(at[0] - sx, at[1] - sy) - 9 * ui);
    }
    if (free > most + 0.5) { most = free; best = at; }
  }
  return best;
}

/** The corner of a lantern that is farthest from the name of its city: right or left, below or above. */
export function freeCorner(view: MapView, id: StationId): readonly [1 | -1, 1 | -1] {
  const [dx, dy] = view.layout.names[id];
  return [dx > 8 ? -1 : 1, dy < -6 ? 1 : -1];
}

/** The next station in a direction, for the arrow keys: near, and rather straight ahead. */
export function neighbourTowards(view: MapView, from: StationId, dx: number, dy: number): StationId {
  const [x, y] = spot(view, from);
  let best = from, least = Infinity;
  for (const { id } of STATIONS) {
    if (id === from) continue;
    const [sx, sy] = spot(view, id), ahead = (sx - x) * dx + (sy - y) * dy, aside = Math.abs((sx - x) * dy - (sy - y) * dx);
    if (ahead <= 0 || aside > ahead * 1.6) continue;
    const cost = ahead + aside * 1.4;
    if (cost < least) { least = cost; best = id; }
  }
  return best;
}
