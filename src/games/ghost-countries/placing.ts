import { boxOf, insideRings, type Spot } from "@/games/jigsaw/region";
import { fromScreen, type Rect, type Size, type View } from "./camera";
import type { Land } from "./plane";

/** Finds places for the names on the map, so that nobody takes one for the name of the country next door. */

export interface Tag {
  /** What the name belongs to: a spot with a little air around it, or the face of a ghost that sleeps there. */
  place: Rect;
  w: number;
  h: number;
  /** Tells whether a point of the screen belongs to the country. On its own ground a name explains itself. */
  ground?: ((at: Spot) => boolean) | null;
  /** Middle of the name when it was placed last, seen from the middle of `place`. It stays there if it can. */
  was?: Spot | null;
  /** The first to stay away when there is little room. */
  minor?: boolean;
}

export type Line = [Spot, Spot];
export interface Placed { rect: Rect; /** From the place to the name, when it would be unclear without. */ line: Line | null }
interface Option extends Placed { cost: number }

const GAP = 4, BESIDE = 3, WAYS = 16, RINGS = [0, 8, 18, 30, 45, 63, 85];
/** From this distance on a name needs a line, unless it stands on its own ground. So does one that is nearer to another country. */
const LINE_FROM = 12;
/** A country narrower than this has no room for a name. */
const NARROW = 14;
/** What is unpleasant, measured in pixels of distance. */
const COVERS = 85, NEARER = 18, ABROAD = 30, TOUCHES = 40, CROSSES = 85, UNDER = 240, MOVES = 12;
/** A name that costs more than this stays away. In a crowd that happens sooner. */
const LIMIT = 260, LIMIT_IN_A_CROWD = 115, CROWD = 10, LIMIT_FOR_MINOR = 45;
const ORDERS = 14, ROUNDS = 3;

const clampTo = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value));
export const middleOf = ({ x, y, w, h }: Rect): Spot => [x + w / 2, y + h / 2];
/** The point of a rectangle that is nearest to another point. */
const nearestIn = ({ x, y, w, h }: Rect, [px, py]: Spot): Spot => [clampTo(x, px, x + w), clampTo(y, py, y + h)];
export const between = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
export const meet = (a: Rect, b: Rect) => a.x < b.x + b.w + BESIDE && b.x < a.x + a.w + BESIDE && a.y < b.y + b.h + BESIDE && b.y < a.y + a.h + BESIDE;
const holds = (out: Rect, { x, y, w, h }: Rect) => x >= out.x && y >= out.y && x + w <= out.x + out.w && y + h <= out.y + out.h;

const side = (a: Spot, b: Spot, c: Spot) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = ([a, b]: Line, [c, d]: Line) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
const cuts = (line: Line, { x, y, w, h }: Rect) => cross(line, [[x, y], [x + w, y + h]]) || cross(line, [[x + w, y], [x, y + h]]);

/** The shortest line from a place to its name. */
export function lineTo(place: Rect, rect: Rect): Line {
  const end = nearestIn(rect, middleOf(place));
  return [place.w > 12 ? nearestIn(place, end) : middleOf(place), end];
}

/** The ground of a country, for its name: the mainland with a coarse outline. */
export function groundOf({ at, room, rings }: Land, view: View, size: Size): Tag["ground"] {
  const main = room * view.k > NARROW && rings.find((ring) => insideRings([ring], at));
  if (!main) return null;
  let last = main[0];
  const coarse = main.filter((point, i) => {
    if (i && Math.hypot(point[0] - last[0], point[1] - last[1]) * view.k < 3) return false;
    last = point;
    return true;
  });
  const [[x0, y0], [x1, y1]] = boxOf([coarse]);
  return (point) => {
    const at = fromScreen(view, size, point);
    return at[0] > x0 && at[0] < x1 && at[1] > y0 && at[1] < y1 && insideRings([coarse], at);
  };
}

/** All places a name could take next to the other countries, the best first. */
function optionsFor({ place, w, h, ground, was }: Tag, others: readonly Tag[], bounds: Rect, avoid: readonly Rect[]): Option[] {
  const options: Option[] = [], [x, y] = middleOf(place);
  const consider = (dx: number, dy: number, extra: number) => {
    const rect = { x: x + dx - w / 2, y: y + dy - h / 2, w, h }, far = between(rect, place);
    if (far < GAP - 1 || !holds(bounds, rect) || avoid.some((other) => meet(rect, other))) return;
    const own = Boolean(ground) && [0.2, 0.5, 0.8].every((part) => ground!([rect.x + w * part, rect.y + h / 2])), gaps = others.map((other) => between(rect, other.place));
    const covered = gaps.filter((its) => !its).length, nearer = own ? 0 : gaps.filter((its) => its < far).length, line = !own && (nearer || far > LINE_FROM) ? lineTo(place, rect) : null;
    const touched = line ? others.filter((other) => cuts(line, other.place)).length : 0, abroad = !own && others.some((other) => other.ground?.([rect.x + w / 2, rect.y + h / 2]));
    options.push({ rect, line, cost: far * (own ? 0.3 : 1) + extra + covered * COVERS + nearer * NEARER + touched * TOUCHES + (abroad ? ABROAD : 0) });
  };
  if (was) consider(...was, -MOVES);
  for (const ring of RINGS) for (let i = 0; i < WAYS; i++) {
    const angle = (i / WAYS) * 2 * Math.PI, ux = Math.cos(angle), uy = Math.sin(angle);
    // Below is best, then above, then beside.
    consider(ux * (place.w / 2 + GAP + ring + w / 2), uy * (place.h / 2 + GAP + ring + h / 2), uy > 0.9 ? 0 : uy < -0.9 ? 2 : Math.abs(ux) > 0.9 ? 4 : 6);
  }
  return options.sort((a, b) => a.cost - b.cost);
}

function clash(a: Placed, b: Placed): number {
  if (meet(a.rect, b.rect)) return Infinity;
  return (a.line && cuts(a.line, b.rect) ? UNDER : 0) + (b.line && cuts(b.line, a.rect) ? UNDER : 0) + (a.line && b.line && cross(a.line, b.line) ? CROSSES : 0);
}

/** A place for every name, or null where there is none. The first name is the most important one and is always shown. */
export function placeNames(tags: readonly Tag[], bounds: Rect, avoid: readonly Rect[]): (Placed | null)[] {
  const options = tags.map((tag, i) => optionsFor(tag, tags.filter((_, j) => j !== i), bounds, avoid));
  const limits = tags.map(({ minor }, i) => (!i ? Infinity : minor ? LIMIT_FOR_MINOR : tags.length < CROWD ? LIMIT : LIMIT_IN_A_CROWD));
  let best: (Placed | null)[] = [], least = Infinity;
  // Whoever comes first takes the best place. So several orders are tried, and the best result counts.
  for (let turn = 0; turn < ORDERS; turn++) {
    const rank = tags.map((_, i) => (!i ? -2 : turn ? Math.sin(i * 12.9898 + turn * 78.233) : i / tags.length)), order = tags.map((_, i) => i).sort((a, b) => rank[a] - rank[b]);
    const chosen: (Placed | null)[] = tags.map(() => null), costs = [...limits];
    for (let round = 0; round < ROUNDS; round++) for (const i of order) {
      chosen[i] = null;
      costs[i] = limits[i];
      for (const option of options[i]) {
        if (option.cost >= costs[i]) break;
        const cost = chosen.reduce((sum, other) => (other ? sum + clash(option, other) : sum), option.cost);
        if (cost < costs[i]) { costs[i] = cost; chosen[i] = option; }
      }
    }
    const sum = costs.reduce((all, cost) => all + cost, 0);
    if (!turn || sum < least) { least = sum; best = chosen; }
  }
  const [first] = tags;
  if (first && !best[0]) {
    const [x, y] = middleOf(first.place), { w, h } = first;
    best[0] = { rect: { x: clampTo(bounds.x, x - w / 2, bounds.x + bounds.w - w), y: clampTo(bounds.y, y + first.place.h / 2 + GAP, bounds.y + bounds.h - h), w, h }, line: null };
    best = best.map((other, i) => (i && other && meet(other.rect, best[0]!.rect) ? null : other));
  }
  return best;
}
