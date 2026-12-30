import { boxOf, edgeDistance, middleOf, sizeOf, type Spot } from "@/games/jigsaw/region";
import type { CountryFeature } from "@/lib/geo";
import { roomiest } from "./plane";

/** Turns countries into the body of a ghost: borders between them taken out, the coast softened. */

type Position = readonly number[];
type Polygon = readonly (readonly Position[])[];

export const polygonsOf = ({ geometry }: Pick<CountryFeature, "geometry">): Polygon[] =>
  (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : []);

/** The map is cut at the date line; both sides of the cut count as the same place. */
const nameOf = ([lng, lat]: Position) => `${lng >= 180 ? lng - 360 : lng},${lat}`;

/** Follows directed edges from point to point until they close or end. */
function strung(edges: Map<string, { from: Position; to: Position }>): Position[][] {
  const starts = new Map<string, string[]>();
  for (const [key, edge] of edges) {
    const from = nameOf(edge.from), list = starts.get(from);
    if (list) list.push(key); else starts.set(from, [key]);
  }
  const lines: Position[][] = [];
  for (const first of [...edges.keys()]) {
    if (!edges.has(first)) continue;
    const line: Position[] = [edges.get(first)!.from];
    let key: string | undefined = first;
    while (key) {
      const edge: { from: Position; to: Position } | undefined = edges.get(key);
      if (!edge) break;
      edges.delete(key);
      line.push(edge.to);
      const next: string[] = starts.get(nameOf(edge.to)) ?? [];
      key = next.find((candidate: string) => edges.has(candidate));
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Neighbours on this map share every point of their border. An edge that is
 * walked in both directions therefore lies between two of the countries.
 */
export function join(polygons: readonly Polygon[]): { rings: Position[][]; seams: Position[][] } {
  const edges = new Map<string, { from: Position; to: Position }>();
  for (const polygon of polygons) for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
    const from = ring[i - 1], to = ring[i], a = nameOf(from), b = nameOf(to);
    if (a !== b) edges.set(`${a}|${b}`, { from, to });
  }
  const outer = new Map<string, { from: Position; to: Position }>(), inner = new Map<string, { from: Position; to: Position }>();
  for (const [key, edge] of edges) {
    const back = `${nameOf(edge.to)}|${nameOf(edge.from)}`;
    if (!edges.has(back)) outer.set(key, edge);
    else if (key < back) inner.set(key, edge);
  }
  return { rings: strung(outer).filter((ring) => ring.length > 3), seams: strung(inner) };
}

/** Points at equal distances along a line, corners rounded off. */
export function soften(line: readonly Spot[], step: number, closed: boolean, rounds = 2, fixed?: number): Spot[] {
  const points = closed ? [...line, line[0]] : [...line];
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = lengths[lengths.length - 1];
  if (!total) return [...line];
  const count = fixed ?? Math.max(closed ? 9 : 2, Math.round(total / step));
  let out: Spot[] = [];
  for (let i = 0, j = 1; i < count + (closed ? 0 : 1); i++) {
    const at = (total * i) / count;
    while (j < lengths.length - 1 && lengths[j] < at) j++;
    const share = lengths[j] === lengths[j - 1] ? 0 : (at - lengths[j - 1]) / (lengths[j] - lengths[j - 1]);
    out.push([points[j - 1][0] + (points[j][0] - points[j - 1][0]) * share, points[j - 1][1] + (points[j][1] - points[j - 1][1]) * share]);
  }
  for (let round = 0; round < rounds; round++) {
    out = out.map((point, i) => {
      if (!closed && (i === 0 || i === out.length - 1)) return point;
      const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length];
      return [(a[0] + 2 * point[0] + b[0]) / 4, (a[1] + 2 * point[1] + b[1]) / 4];
    });
  }
  return out;
}

const signedArea = (ring: readonly Spot[]) => {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return sum / 2;
};

/** Rough size of a ring on the globe, to compare the polygons of one country. */
const ringSize = (ring: readonly Position[]) => Math.abs(signedArea(ring.map(([lng, lat]): Spot => [lng * Math.cos((lat * Math.PI) / 180), lat])));

export interface GhostShape {
  /** Closed lines, the largest first. One unit is the longer side of the whole shape, zero its middle. */
  rings: Spot[][];
  /** Borders between the countries it broke into. */
  seams: Spot[][];
  /** The outlines of those countries by code. */
  pieces: ReadonlyMap<string, Spot[][]>;
  width: number;
  height: number;
  /** Where the middle lies on the plane, and how many kilometres a unit has. */
  origin: Spot;
  km: number;
  /** The widest place, for the eyes. Where the countries do not touch, every one of them has a face. */
  faces: Face[];
}

export interface Face { at: Spot; room: number }

/** Points of the main line, the same number for every ghost, so that one shape can turn into another. */
export const MAIN_POINTS = 260;
const DETAIL = 1 / 105;
const SPECK = 0.0016;
const MAX_ISLANDS = 26;
/** Islands farther away than this share of the mainland would only make the ghost small. Large ones always belong to it. */
const NEAR = 0.3;
const NEAR_KM = 250;
const LARGE = 0.25;

export interface Part { code: string; polygons: readonly Polygon[] }

/** The mainland and what lies around it, from island to island. The mainland of every country in play stays. */
function company(rings: readonly Spot[][], areas: readonly number[], order: readonly number[], needed: (i: number) => boolean): number[] {
  const [main, ...others] = order, reach = Math.max(NEAR_KM, sizeOf(boxOf([rings[main]])) * NEAR), kept = [main];
  for (const i of others) {
    const step = Math.max(1, Math.floor(rings[i].length / 8)), shore = rings[i].filter((_, k) => k % step === 0);
    if (needed(i) || Math.abs(areas[i]) >= Math.abs(areas[main]) * LARGE || kept.some((k) => shore.some((point) => edgeDistance([rings[k]], point) <= reach))) kept.push(i);
  }
  return kept.slice(0, MAX_ISLANDS);
}

export function ghostShape(parts: readonly Part[], project: (at: Position) => Spot): GhostShape {
  const whole = join(parts.flatMap((part) => part.polygons));
  const flat = whole.rings.map((ring) => ring.map(project));
  const areas = flat.map(signedArea), largest = Math.max(...areas.map(Math.abs));
  const sign = Math.sign(areas[areas.findIndex((area) => Math.abs(area) === largest)]);
  const order = flat.map((_, i) => i)
    .filter((i) => Math.sign(areas[i]) === sign && Math.abs(areas[i]) >= largest * SPECK)
    .sort((a, b) => Math.abs(areas[b]) - Math.abs(areas[a]));
  const mainlands = new Set(parts.flatMap(({ polygons }) => polygons.reduce((best, polygon) => (ringSize(polygon[0]) > ringSize(best[0]) ? polygon : best))[0].map(nameOf)));
  const kept = company(flat, areas, order, (i) => whole.rings[i].some((point) => mainlands.has(nameOf(point)))).map((i) => flat[i]), box = boxOf(kept), km = sizeOf(box), origin = middleOf(box);
  const local = (line: readonly Spot[]) => line.map(([x, y]): Spot => [(x - origin[0]) / km, (y - origin[1]) / km]);
  const rings = kept.map((ring, index) => fromTop(soften(local(ring), DETAIL, true, 2, index ? undefined : MAIN_POINTS)));
  const pieces = new Map(parts.map(({ code, polygons }) => {
    const own = polygons.map((polygon) => polygon[0].map(project)), most = Math.max(...own.map((ring) => Math.abs(signedArea(ring))));
    return [code, own.filter((ring) => Math.abs(signedArea(ring)) >= Math.min(most, largest * SPECK)).map((ring) => soften(local(ring), DETAIL, true, 1))];
  }));
  const [[x0, y0], [x1, y1]] = boxOf(rings);
  const seams = whole.seams.map((line) => soften(local(line.map(project)), DETAIL, false, 1)).filter((line) => line.length > 2);
  const bodies = parts.length > 1 && !seams.length ? [...pieces.values()].map((own) => own.reduce((best, ring) => (sizeOf(boxOf([ring])) > sizeOf(boxOf([best])) ? ring : best))) : [rings[0]];
  return { rings, seams, pieces, width: x1 - x0, height: y1 - y0, origin, km, faces: bodies.map((ring) => roomiest([ring], [[-1, -1], [1, 1]])) };
}

/** Starts a closed line at its highest point and walks it clockwise, so that shapes can be blended. */
export function fromTop(ring: Spot[]): Spot[] {
  const way = signedArea(ring) > 0 ? [...ring].reverse() : ring;
  const top = way.reduce((best, point, i) => (point[1] < way[best][1] ? i : best), 0);
  return [...way.slice(top), ...way.slice(0, top)];
}

/** A ghost without a country: the old bed sheet with a wavy hem. */
export function sheetShape(): Pick<GhostShape, "rings" | "width" | "height" | "faces"> {
  const half = 0.36, top = -0.5, bottom = 0.5, line: Spot[] = [];
  for (let i = 0; i <= 40; i++) {
    const angle = Math.PI * (1 + i / 40);
    line.push([Math.cos(angle) * half, top + half + Math.sin(angle) * half]);
  }
  const waves = 4;
  for (let i = 0; i <= 80; i++) {
    const s = i / 80;
    line.push([half * (1.06 - 2.12 * s), bottom - 0.055 + 0.055 * Math.cos(s * waves * 2 * Math.PI)]);
  }
  return { rings: [fromTop(soften(line, DETAIL, true, 2, MAIN_POINTS))], width: half * 2.12, height: 1, faces: [{ at: [0, -0.16], room: 0.33 }] };
}
