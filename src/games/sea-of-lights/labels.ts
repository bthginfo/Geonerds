import { distanceTo, inside, type Layout, type Point } from "./layout";

export type Rect = [left: number, top: number, right: number, bottom: number];
export interface Label {
  index: number;
  lines: string[];
  /** Middle of the text. */
  x: number;
  y: number;
  /** What the name covers. A tap on it is meant for its country. */
  box: Rect;
  /** There is no room on its own ground, so the name hangs on the lamp as a little sign. */
  sign: boolean;
}

const meet = (a: Rect, b: Rect, gap: number) => a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap;
const between = (a: Rect, b: Rect) => Math.hypot(Math.max(a[0] - b[2], b[0] - a[2], 0), Math.max(a[1] - b[3], b[1] - a[3], 0));
/** How much of the line from a to b lies in the box, in pixels. */
function within([ax, ay]: Point, [bx, by]: Point, [left, top, right, bottom]: Rect): number {
  if (Math.max(ax, bx) <= left || Math.min(ax, bx) >= right || Math.max(ay, by) <= top || Math.min(ay, by) >= bottom) return 0;
  const dx = bx - ax, dy = by - ay, x = dx ? [(left - ax) / dx, (right - ax) / dx].sort((a, b) => a - b) : [0, 1], y = dy ? [(top - ay) / dy, (bottom - ay) / dy].sort((a, b) => a - b) : [0, 1];
  return Math.max(0, Math.min(1, x[1], y[1]) - Math.max(0, x[0], y[0])) * Math.hypot(dx, dy);
}
/** Points along the edge of a text box; if they all lie somewhere, so does the text. */
const rim = ([left, top, right, bottom]: Rect): Point[] => [0, 0.25, 0.5, 0.75, 1].flatMap((k): Point[] => [[left + (right - left) * k, top], [left + (right - left) * k, bottom]]).concat([[left, (top + bottom) / 2], [right, (top + bottom) / 2]]);

/** Long names in two lines, broken where the halves are most alike. */
function halves(name: string): string[] | null {
  const breaks = [...name.matchAll(/[ -]/g)].map((found) => found.index + (found[0] === "-" ? 1 : 0));
  if (!breaks.length) return null;
  const at = breaks.reduce((best, here) => (Math.abs(here - name.length / 2) < Math.abs(best - name.length / 2) ? here : best));
  return [name.slice(0, at).trim(), name.slice(at).trim()];
}

/** Outlines with a point every few pixels: enough to find room for a name, and many times faster. */
const COARSE = 2;
const thin = (rings: readonly Point[][]): Point[][] => rings.map((ring) => ring.reduce<Point[]>((kept, point) => {
  const last = kept[kept.length - 1];
  if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) >= COARSE) kept.push(point);
  return kept;
}, [])).filter((ring) => ring.length > 2);
const boundsOf = (rings: readonly Point[][]): Rect => rings.flat().reduce<Rect>((box, [x, y]) => [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

/** What a lamp covers with its flame and the powder around its foot. */
const FOOT = 0.5;
export const lampRect = ({ lamp }: Layout, [x, y]: Point): Rect => [x - lamp * 0.6, y - lamp * 0.66, x + lamp * 0.6, y + lamp * FOOT];

/** On boards with up to this many countries every small one in the midst of others gets a sign. */
const SIGNS = 8;
/** On larger boards it only gets one where the sign hides no more than these few pixels of a border. */
export const HIDES = 10;
/** Pixels between a name and the lamps of others. */
const CLEAR = 7;

/**
 * Names where there is room for them: on the country itself, else (for small ones on a coast) on the sea beside it,
 * else across its border, as long as most of the name stands on its own land, else on a sign at the lamp or farther out
 * at sea. All others are only named when they are pressed. A country may have a second, shorter name for the map.
 */
export function placeLabels(layout: Layout, names: readonly (readonly string[])[], measure: (text: string) => number): Label[] {
  const { lamp, free, text: size } = layout, land = thin(layout.land);
  const spots = layout.spots.map((spot) => { const rings = thin(spot.rings); return { ...spot, rings, bounds: boundsOf(rings) }; }), lamps = spots.map((spot) => lampRect(layout, spot.lamp)), taken: Rect[] = [], labels: Label[] = [];
  const attempt = (index: number, places: (width: number, height: number) => Point[], suits: (box: Rect, middle: Point) => boolean, sign = false) => {
    // At first well away from all other lamps, then anywhere it cannot be taken for the name of another one.
    for (const clear of [CLEAR, 0]) for (const lines of names[index].flatMap((name) => { const two = halves(name); return two ? [[name], two] : [[name]]; })) {
      const width = Math.max(...lines.map(measure)) + (sign ? 11 : 0), height = lines.length * size * 1.15 + (sign ? 3 : 0);
      for (const [x, y] of places(width, height)) {
        const box: Rect = [x - width / 2, y - height / 2, x + width / 2, y + height / 2];
        // The left edge belongs to the source of the map.
        if (box[0] < free[0] + 2 || box[2] > free[2] + 8 || box[1] < free[1] || box[3] > free[3]) continue;
        if (lamps.some((other) => meet(box, other, 1)) || taken.some((other) => meet(box, other, 4))) continue;
        const near = Math.max(clear, Math.min(between(box, lamps[index]) - 1.5, 14));
        if (lamps.some((other, n) => n !== index && between(box, other) < near) || !suits(box, [x, y])) continue;
        taken.push(box);
        labels.push({ index, lines, x, y, box, sign });
        return true;
      }
    }
    return false;
  };
  const around = ([x, y]: Point) => (width: number, height: number) => [0, 0.15, -0.15, 0.3, -0.3, 0.42, -0.42].flatMap((shift): Point[] => [[x + shift * width, y + lamp * FOOT + height / 2 + 1.5], [x + shift * width, y - lamp * 0.66 - height / 2 - 2]])
    .concat([[x + lamp * 0.6 + width / 2 + 3, y], [x - lamp * 0.6 - width / 2 - 3, y]]);
  const beside = ([x, y]: Point, gaps: number[]) => (width: number, height: number) => gaps.flatMap((gap): Point[] => [
    [x + lamp * 0.6 + gap + width / 2, y - 2], [x - lamp * 0.6 - gap - width / 2, y - 2], [x, y + lamp * FOOT + gap + height / 2], [x, y - lamp * 0.66 - gap - height / 2],
    ...[1, -1].flatMap((side): Point[] => [[x + side * (lamp * 0.4 + gap + width / 2), y + lamp * 0.3 + gap], [x + side * (lamp * 0.4 + gap + width / 2), y - lamp * 0.6 - gap], [x + side * (gap + width * 0.3), y + lamp * FOOT + gap + height / 2], [x + side * (gap + width * 0.3), y - lamp * 0.66 - gap - height / 2]]),
  ]);
  const own = (index: number, [px, py]: Point) => inside(spots[index].rings, px, py);
  /** Out at sea a name has to lie closer to its own country than to any other. */
  const belongs = (index: number, [px, py]: Point) => {
    const near = distanceTo(spots[index].rings, px, py);
    return spots.every(({ rings, bounds: [x1, y1, x2, y2] }, other) => other === index || Math.hypot(Math.max(x1 - px, 0, px - x2), Math.max(y1 - py, 0, py - y2)) > near || distanceTo(rings, px, py) > near);
  };

  const borders = layout.borders.flatMap(({ lines }) => lines).map((line) => ({ line, bounds: boundsOf([line]) }));
  /** Length of the borders under a sign. */
  const hidden = (box: Rect) => borders.reduce((sum, { line, bounds }) => (meet(bounds, box, 0) ? line.reduce((all, point, i) => (i ? all + within(line[i - 1], point, box) : all), sum) : sum), 0);
  const hanging = (lampAt: Point, most: number) => (width: number, height: number) => {
    const [x, y] = lampAt, side = lamp * 0.6 + width / 2 + 2;
    const places: Point[] = [...around(lampAt)(width, height), ...[0, 0.24, -0.24].flatMap((shift): Point[] => [[x + side, y + shift * lamp], [x - side, y + shift * lamp]])];
    return places.map((place) => ({ place, cost: hidden([place[0] - width / 2, place[1] - height / 2, place[0] + width / 2, place[1] + height / 2]) })).filter(({ cost }) => cost <= most).sort((a, b) => a.cost - b.cost).map(({ place }) => place);
  };

  let left = [...spots.keys()].sort((a, b) => spots[b].room - spots[a].room);
  const pass = (fits: (index: number) => boolean) => { left = left.filter((index) => !fits(index)); };
  pass((index) => attempt(index, around(spots[index].lamp), (box) => rim(box).every((point) => own(index, point) && distanceTo(spots[index].rings, ...point) > 2)));
  const atSea = (gaps: number[]) => (index: number) => distanceTo(spots[index].rings, ...spots[index].lamp) < lamp && attempt(index, beside(spots[index].lamp, gaps), (box, middle) => rim(box).every(([px, py]) => !inside(land, px, py)) && belongs(index, middle));
  pass(atSea([5, 12]));
  pass((index) => attempt(index, around(spots[index].lamp), (box, middle) => own(index, middle) && distanceTo(spots[index].rings, ...middle) > 4 && rim(box).filter((point) => own(index, point)).length >= 8));
  pass((index) => attempt(index, hanging(spots[index].lamp, spots.length <= SIGNS ? Infinity : HIDES), () => true, true));
  pass(atSea([20, 30]));
  return labels;
}
