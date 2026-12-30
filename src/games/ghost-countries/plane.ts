import { getCountryByCca3, getCountryByCcn3 } from "@/data/countries";
import { boxOf, edgeDistance, insideRings, middleOf, ringArea, sizeOf, type Box, type Spot, type World } from "@/games/jigsaw/region";
import type { CountryFeature } from "@/lib/geo";
import type { Region } from "./regions";

/**
 * A part of the world laid flat, in kilometres from its middle: x to the east, y to the south.
 * Everything on the map and every ghost of the region share these coordinates, so a ghost fits its country exactly.
 */

/** The map has no number for Kosovo. It takes part in the game under this code. */
export const KOSOVO = "XKX";
export const featureOf = (world: World, code: string): CountryFeature | undefined => (code === KOSOVO ? world.list.find((land) => land.properties.name === "Kosovo") : world.byId.get(String(getCountryByCca3(code)?.ccn3)));
const EARTH_KM = 6371;
const RAD = Math.PI / 180;
/** The world map leaves out Tuvalu: the middles of its islands, the capital first. */
const TUVALU: Spot[] = [[179.2, -8.51], [178.68, -7.48], [178.38, -8.06], [177.15, -7.19], [176.32, -6.3], [177.35, -6.11], [176.14, -5.69], [179.88, -9.38]];
const ISLET_KM = 5;
/** Beyond the region the map runs on, so that no edge shows on wide screens. */
const SIGHT_KM = 5600;

export interface Land {
  /** Country code; null for ground nobody is asked about. */
  code: string | null;
  rings: Spot[][];
  box: Box;
  /** The spot with the most room inside the region: for its dot, its name and the lantern. */
  at: Spot;
  /** Distance from there to the nearest edge; zero outside the region. */
  room: number;
  /** Around its mainland, as far as the region shows it. */
  main: Box;
}

export interface Plane {
  region: Region;
  lands: Land[];
  byCode: ReadonlyMap<string, Land>;
  project: (at: readonly number[]) => Spot;
}

type Unit = [number, number, number];
const unitOf = ([lng, lat]: readonly number[]): Unit => {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lng * RAD), c * Math.sin(lng * RAD), Math.sin(lat * RAD)];
};

/** Lambert's equal-area map around the middle of the region, for points given as unit vectors. */
function flattener({ at: [lng, lat] }: Region): (point: Unit) => Spot {
  const sinL = Math.sin(lng * RAD), cosL = Math.cos(lng * RAD), sinP = Math.sin(lat * RAD), cosP = Math.cos(lat * RAD);
  return ([x, y, z]) => {
    const along = x * cosL + y * sinL, east = y * cosL - x * sinL, near = along * cosP + z * sinP, north = z * cosP - along * sinP;
    const k = EARTH_KM * Math.sqrt(2 / Math.max(1e-9, 1 + near));
    return [k * east, -k * north];
  };
}

/** Projects single points of a region. */
export function projector(region: Region): (at: readonly number[]) => Spot {
  const flat = flattener(region);
  return (at) => flat(unitOf(at));
}

/** A polygon of the world map with a circle around it, worked out once for all regions. */
interface Piece { rings: Unit[][]; middle: Unit; radius: number }
const pieces = new WeakMap<CountryFeature, Piece[]>();

function piecesOf(feature: CountryFeature): Piece[] {
  const known = pieces.get(feature);
  if (known) return known;
  const { geometry } = feature;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  const made = polygons.map((polygon): Piece => {
    const rings = polygon.map((ring) => ring.map(unitOf)), sum: Unit = [0, 0, 0];
    for (const point of rings[0]) for (let i = 0; i < 3; i++) sum[i] += point[i];
    const length = Math.hypot(...sum) || 1, middle: Unit = [sum[0] / length, sum[1] / length, sum[2] / length];
    let nearest = 1;
    for (const point of rings[0]) nearest = Math.min(nearest, dot(point, middle));
    return { rings, middle, radius: Math.acos(Math.max(-1, nearest)) };
  });
  pieces.set(feature, made);
  return made;
}
const dot = (a: Unit, b: Unit) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function thinned(rings: readonly Spot[][], gap: number): Spot[][] {
  return rings.map((ring) => {
    if (ring.length < 40) return ring;
    let last = ring[0];
    const kept = ring.filter((point, index) => {
      if (index && Math.hypot(point[0] - last[0], point[1] - last[1]) < gap) return false;
      last = point;
      return true;
    });
    return kept.length > 6 ? kept : ring;
  });
}

/** How far it is from a point inside to the nearest edge; -1 outside, and as soon as an edge turns out closer than `least`. */
function roomAround(rings: readonly Spot[][], [px, py]: Spot, least: number): number {
  let inside = false, nearest = Infinity;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    if (ay > py !== by > py && px < (dx * (py - ay)) / dy + ax) inside = !inside;
    const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0, ex = ax + t * dx - px, ey = ay + t * dy - py;
    nearest = Math.min(nearest, ex * ex + ey * ey);
    if (nearest <= least * least) return -1;
  }
  return inside ? Math.sqrt(nearest) : -1;
}

/** The point with the most ground around it, looking only inside `within`. */
export function roomiest(rings: readonly Spot[][], within: Box): { at: Spot; room: number } {
  const whole = boxOf(rings);
  const x0 = Math.max(whole[0][0], within[0][0]), y0 = Math.max(whole[0][1], within[0][1]);
  const x1 = Math.min(whole[1][0], within[1][0]), y1 = Math.min(whole[1][1], within[1][1]);
  if (x1 <= x0 || y1 <= y0) return { at: middleOf(whole), room: 0 };
  const span = Math.max(x1 - x0, y1 - y0), lines = thinned(rings, span / 45);
  const roomAt = (at: Spot) => {
    const border = Math.min(at[0] - within[0][0], within[1][0] - at[0], at[1] - within[0][1], within[1][1] - at[1]);
    return border > best.room ? Math.min(border, roomAround(lines, at, Math.max(0, best.room))) : -1;
  };
  let best: { at: Spot; room: number } = { at: [(x0 + x1) / 2, (y0 + y1) / 2], room: -1 };
  let step = span / 13;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) {
    const room = roomAt([x, y]);
    if (room > best.room) best = { at: [x, y], room };
  }
  for (let round = 0; round < 4; round++) {
    step /= 2.4;
    const [cx, cy] = best.at;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const at: Spot = [cx + i * step, cy + j * step], room = roomAt(at);
      if (room > best.room) best = { at, room };
    }
  }
  return { at: best.at, room: Math.max(0, best.room) };
}

const islet = ([x, y]: Spot, radius: number): Spot[] => Array.from({ length: 9 }, (_, i) => [x + Math.cos((i / 8) * 2 * Math.PI) * radius, y + Math.sin((i / 8) * 2 * Math.PI) * radius]);

const touches = (a: Box, b: Box) => a[1][0] > b[0][0] && a[0][0] < b[1][0] && a[1][1] > b[0][1] && a[0][1] < b[1][1];

const overlap = (a: Box, b: Box): Box => [[Math.max(a[0][0], b[0][0]), Math.max(a[0][1], b[0][1])], [Math.min(a[1][0], b[1][0]), Math.min(a[1][1], b[1][1])]];

export function layFlat(world: readonly CountryFeature[], region: Region): Plane {
  const middle = unitOf(region.at), flat = flattener(region), sight = SIGHT_KM / EARTH_KM;
  const frame: Box = [[-region.wide / 2, -region.tall / 2], [region.wide / 2, region.tall / 2]];
  const lands: Land[] = [];
  for (const feature of world) {
    const rings = piecesOf(feature)
      .filter((piece) => Math.acos(Math.max(-1, Math.min(1, dot(piece.middle, middle)))) - piece.radius < sight)
      .flatMap((piece) => piece.rings.map((ring) => ring.map(flat)));
    if (!rings.length) continue;
    const code = feature.id ? getCountryByCcn3(feature.id)?.cca3 ?? null : feature.properties.name === "Kosovo" ? KOSOVO : null;
    const box = boxOf(rings), inside = code && touches(box, frame) ? rings.filter((ring) => touches(boxOf([ring]), frame)) : [];
    if (!inside.length) { lands.push({ code, rings, box, at: middleOf(box), room: 0, main: box }); continue; }
    // A country of many islands is found where most of its ground lies.
    const main = inside.reduce((best, ring) => (ringArea(ring) > ringArea(best) ? ring : best));
    lands.push({ code, rings, box, main: overlap(boxOf([main]), frame), ...roomiest([main, ...inside.filter((ring) => ring !== main && insideRings([main], ring[0]))], frame) });
  }
  const tuvalu = TUVALU.map((at) => flat(unitOf(at)));
  if (touches(boxOf([tuvalu]), frame)) {
    const rings = tuvalu.map((at, i) => islet(at, i ? ISLET_KM : ISLET_KM * 2));
    lands.push({ code: "TUV", rings, box: boxOf(rings), at: tuvalu[0], room: ISLET_KM * 2, main: boxOf([rings[0]]) });
  }
  const byCode = new Map<string, Land>();
  for (const land of lands) {
    if (!land.code) continue;
    const other = byCode.get(land.code);
    if (!other || sizeOf(land.box) > sizeOf(other.box)) byCode.set(land.code, land);
  }
  return { region, lands, byCode, project: projector(region) };
}

const inBox = ([[x0, y0], [x1, y1]]: Box, [x, y]: Spot, reach = 0) => x >= x0 - reach && x <= x1 + reach && y >= y0 - reach && y <= y1 + reach;

/** The land under a point. */
export function landAt(plane: Plane, at: Spot): Land | null {
  return plane.lands.find((land) => inBox(land.box, at) && insideRings(land.rings, at)) ?? null;
}

/** Which part of France a map shows, when it is not the one in Europe. */
export function overseasFrance(plane: Plane): "guiana" | "islands" | null {
  const land = plane.byCode.get("FRA"), near = (at: Spot) => { const [x, y] = plane.project(at); return Math.hypot(x - land!.at[0], y - land!.at[1]) < 700; };
  return !land || near([2.4, 46.6]) ? null : near([-53.1, 4]) ? "guiana" : "islands";
}

/** Countries within `reach` kilometres of a point with their distance, nearest first; zero inside. */
export function landsNear(plane: Plane, at: Spot, reach: number): { land: Land; distance: number }[] {
  return plane.lands.flatMap((land) => {
    if (!land.code || !inBox(land.box, at, reach)) return [];
    const distance = insideRings(land.rings, at) ? 0 : edgeDistance(land.rings, at);
    return distance <= reach ? [{ land, distance }] : [];
  }).sort((a, b) => a.distance - b.distance);
}

/** The countries of the region that can be tapped, from north to south and west to east. */
export function readingOrder(plane: Plane): Land[] {
  const { wide, tall } = plane.region, bands = 5;
  const band = (land: Land) => Math.floor(((land.at[1] + tall / 2) / tall) * bands);
  return plane.lands
    .filter((land) => land.code && plane.byCode.get(land.code) === land && land.room > 0 && Math.abs(land.at[0]) <= wide / 2 && Math.abs(land.at[1]) <= tall / 2)
    .sort((a, b) => band(a) - band(b) || a.at[0] - b.at[0]);
}
