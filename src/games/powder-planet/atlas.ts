import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { angleBetween, clamp, dot, toLatLng, toVec3, wrapLng, type LatLng, type Vec3 } from "@/components/globe/math";
import { getCountryByCcn3 } from "@/data/countries";
import { GEO_COMPANIONS } from "@/lib/geo-companions";

/** The map as data: outlines to draw, and answers to "what lies here" and "how far is it to that country". */

export type Line = [number, number][];
/** A border or a coast with the owners on its sides; a coast has the same owner twice. */
export interface Edge { line: Line; owners: [number, number] }
/** One piece of land. Longitudes run on past 180 instead of jumping, so every ring is closed and compact. */
export interface Piece {
  owner: number;
  rings: Line[];
  /** The same corners as unit vectors, three numbers each. */
  corners: Float64Array[];
  west: number; east: number; south: number; north: number;
  /** Square degrees at true scale. */
  size: number;
  /** Runs once around the pole. */
  polar: boolean;
}
export interface Atlas {
  /** Owner index to key: the country code, or the name in the map file for land that is no country of its own here. */
  keys: string[];
  owners: Map<string, number>;
  pieces: Piece[];
  /** Pieces of each owner, largest first. */
  parts: Piece[][];
  borders: Edge[];
  coasts: Edge[];
}

const RAD = Math.PI / 180;
/** Islets below this size (square degrees) are left out, unless they are all a country has. */
const SPECK = 0.012;
/** The same for countries with a mainland larger than this, where nobody misses a skerry. */
const SKERRY = 0.045, MAINLAND = 20;

/** Douglas-Peucker. Keeps both ends, and three corners of a loop. */
function thin(points: Line, tolerance: number): Line {
  const n = points.length;
  if (n < 5) return points;
  const keep = new Uint8Array(n), stack: [number, number][] = [];
  keep[0] = keep[n - 1] = 1;
  if (points[0][0] === points[n - 1][0] && points[0][1] === points[n - 1][1]) {
    // A loop has no length between its ends: cut it at the farthest corner first.
    let far = 0, best = -1;
    for (let i = 1; i < n - 1; i++) { const d = Math.hypot(points[i][0] - points[0][0], points[i][1] - points[0][1]); if (d > best) { best = d; far = i; } }
    keep[far] = keep[Math.floor(far / 2)] = 1;
    stack.push([0, Math.floor(far / 2)], [Math.floor(far / 2), far], [far, n - 1]);
  } else stack.push([0, n - 1]);
  while (stack.length) {
    const [a, b] = stack.pop()!;
    if (b - a < 2) continue;
    const [ax, ay] = points[a], [bx, by] = points[b], squeeze = Math.cos(((ay + by) / 2) * RAD), dx = (bx - ax) * squeeze, dy = by - ay, long = dx * dx + dy * dy;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = (points[i][0] - ax) * squeeze, py = points[i][1] - ay, t = long ? clamp((px * dx + py * dy) / long, 0, 1) : 0, d = (px - dx * t) ** 2 + (py - dy * t) ** 2;
      if (d > worst) { worst = d; at = i; }
    }
    if (at < 0 || worst < tolerance * tolerance) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep[i]);
}

/** Long straight borders follow a parallel, not the shortest way: they get corners in between. */
function dense(points: Line, limit = 3): Line {
  const out: Line = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], dx = wrapLng(bx - ax), long = Math.hypot(dx * Math.cos(((ay + by) / 2) * RAD), by - ay), parts = Math.min(60, Math.ceil(long / limit));
    for (let k = 1; k < parts; k++) out.push([ax + (dx * k) / parts, ay + ((by - ay) * k) / parts]);
    out.push(points[i]);
  }
  return out;
}

const unroll = (ring: readonly (readonly number[])[], start = ring[0][0]): Line => {
  let previous = start;
  return ring.map(([lng, lat]) => { previous += wrapLng(lng - previous); return [previous, lat]; });
};

function areaOf(ring: Line): number {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) sum += (ring[i][0] - ring[i - 1][0]) * (Math.sin(ring[i][1] * RAD) + Math.sin(ring[i - 1][1] * RAD));
  return Math.abs(sum / 2) / RAD;
}

const vectors = (ring: Line): Float64Array => {
  const out = new Float64Array(ring.length * 3);
  ring.forEach(([lng, lat], i) => out.set(toVec3(lat, lng), i * 3));
  return out;
};

function pieceOf(owner: number, rings: Line[]): Piece {
  const outer = rings[0];
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const [lng, lat] of outer) { west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat); }
  const polar = Math.abs(outer[outer.length - 1][0] - outer[0][0]) > 300;
  const size = Math.max(1e-6, areaOf(outer) - rings.slice(1).reduce((sum, ring) => sum + areaOf(ring), 0));
  return { owner, rings, corners: rings.map(vectors), west, east, south: polar ? -90 : south, north, size, polar };
}

/** Companion pieces (Somaliland, Northern Cyprus and others) belong to the country the whole site draws them with. */
const companions = new Map(Object.entries(GEO_COMPANIONS).flatMap(([id, names]) => names.map((name) => [name, id] as const)));

/** Turns the map file (countries-50m) into the atlas. */
export function buildAtlas(source: unknown): Atlas {
  const raw = source as Topology, { transform } = raw;
  const arcs = raw.arcs.map((arc) => {
    let x = 0, y = 0;
    const points = arc.map(([dx, dy]): [number, number] => {
      if (!transform) return [dx, dy];
      x += dx; y += dy;
      return [x * transform.scale[0] + transform.translate[0], y * transform.scale[1] + transform.translate[1]];
    });
    // Small outlines keep their detail, long coasts lose what nobody can see.
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (const [lng, lat] of points) { west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat); }
    return dense(thin(points, clamp(Math.max(east - west, north - south) * 0.03, 0.01, 0.045)));
  });
  const topology = { ...raw, arcs } as unknown as Topology;
  delete (topology as { transform?: unknown }).transform;

  const keys: string[] = [], owners = new Map<string, number>();
  const geometries = (topology.objects.countries as unknown as { geometries: { id?: string; arcs?: unknown; properties?: { name?: string } }[] }).geometries;
  const ownerOf = geometries.map(({ id, properties }) => {
    const name = properties?.name ?? "", country = getCountryByCcn3(id ?? companions.get(name) ?? ""), key = country?.cca3 ?? name;
    let owner = owners.get(key);
    if (owner === undefined) { owner = keys.length; keys.push(key); owners.set(key, owner); }
    return owner;
  });

  const all: Piece[] = [];
  const collection = feature(topology, topology.objects.countries) as unknown as GeoJSON.FeatureCollection;
  collection.features.forEach(({ geometry: shape }, index) => {
    const polygons = shape.type === "Polygon" ? [shape.coordinates] : shape.type === "MultiPolygon" ? shape.coordinates : [];
    for (const polygon of polygons) {
      // The pole itself is a ring in the file. The coast around it is the outline we want.
      const rings = polygon.filter((ring) => ring.length > 3 && ring.some(([, lat]) => lat > -89));
      if (!rings.length) continue;
      const outer = unroll(rings[0]);
      all.push(pieceOf(ownerOf[index], [outer, ...rings.slice(1).map((ring) => unroll(ring, outer[0][0] + wrapLng(ring[0][0] - outer[0][0])))]));
    }
  });
  const parts: Piece[][] = keys.map(() => []), dropped = new Set<string>(), corner = ([lng, lat]: Line[number]) => `${wrapLng(lng).toFixed(5)},${lat.toFixed(5)}`;
  for (const piece of [...all].sort((a, b) => b.size - a.size)) {
    const main = parts[piece.owner][0];
    if (main && piece.size < (main.size > MAINLAND ? SKERRY : SPECK)) dropped.add(corner(piece.rings[0][0]));
    else parts[piece.owner].push(piece);
  }

  // Arcs two countries share are borders, the others coast. Lines inside one country are neither.
  const users = new Map<number, number[]>();
  const visit = (entry: unknown, owner: number): void => {
    if (typeof entry === "number") { const arc = entry < 0 ? ~entry : entry, list = users.get(arc); if (list) list.push(owner); else users.set(arc, [owner]); } else if (Array.isArray(entry)) entry.forEach((part) => visit(part, owner));
  };
  geometries.forEach((geometry, index) => visit(geometry.arcs, ownerOf[index]));
  const borders: Edge[] = [], coasts: Edge[] = [];
  arcs.forEach((arc, index) => {
    const list = users.get(index);
    if (!list || arc.every(([, lat]) => lat < -89)) return;
    if (list.length === 1) { if (!dropped.has(corner(arc[0]))) coasts.push({ line: unroll(arc), owners: [list[0], list[0]] }); }
    else if (list[0] !== list[1]) borders.push({ line: unroll(arc), owners: [list[0], list[1]] });
  });
  return { keys, owners, pieces: parts.flat(), parts, borders, coasts };
}

// ── What lies here ──

function inside(ring: Line, lng: number, lat: number): boolean {
  let odd = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
    if (ay > lat !== by > lat && lng < ax + ((bx - ax) * (lat - ay)) / (by - ay)) odd = !odd;
  }
  return odd;
}

function holds(piece: Piece, lat: number, lng: number): boolean {
  if (lat < piece.south || lat > piece.north) return false;
  // Longitudes of a piece may run on past 180.
  let x = lng;
  while (x < piece.west) x += 360;
  while (x - 360 >= piece.west) x -= 360;
  if (piece.polar) {
    // South of the coast at this longitude.
    const ring = piece.rings[0];
    let coast = -90;
    for (let i = 1; i < ring.length; i++) { const [ax, ay] = ring[i - 1], [bx, by] = ring[i]; if (ax > x !== bx > x) coast = Math.max(coast, ay + ((by - ay) * (x - ax)) / (bx - ax)); }
    return lat < coast;
  }
  return x <= piece.east && inside(piece.rings[0], x, lat) && !piece.rings.slice(1).some((ring) => inside(ring, x, lat));
}

/** Owner of the land under a point, -1 for the sea. The smallest piece wins, so enclaves are found. */
export function ownerAt(atlas: Atlas, { lat, lng }: LatLng): number {
  let best: Piece | null = null;
  for (const piece of atlas.pieces) if ((!best || piece.size < best.size) && holds(piece, lat, lng)) best = piece;
  return best ? best.owner : -1;
}

// ── How far is it ──

/** The nearest place of a piece's outline: angle in radians and the place itself. */
function nearestOn(piece: Piece, p: Vec3, limit: number): { angle: number; at: Vec3 } | null {
  let best = Math.cos(Math.min(Math.PI, limit)), at: Vec3 | null = null;
  for (const c of piece.corners) {
    for (let i = 3; i < c.length; i += 3) {
      const ax = c[i - 3], ay = c[i - 2], az = c[i - 1], dx = c[i] - ax, dy = c[i + 1] - ay, dz = c[i + 2] - az, long = dx * dx + dy * dy + dz * dz;
      const t = long ? Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - ay) * dy + (p[2] - az) * dz) / long)) : 0;
      const x = ax + dx * t, y = ay + dy * t, z = az + dz * t, close = (x * p[0] + y * p[1] + z * p[2]) / Math.sqrt(x * x + y * y + z * z);
      if (close > best) { best = close; at = [x, y, z]; }
    }
  }
  if (!at) return null;
  const l = Math.hypot(...at), unit: Vec3 = [at[0] / l, at[1] / l, at[2] / l];
  return { angle: angleBetween(p, unit), at: unit };
}

export interface Near { owner: number; /** Radians; 0 inside the country. */ angle: number; /** The nearest place of the country. */ at: Vec3 }

/** The nearest place of one country. */
export function reach(atlas: Atlas, owner: number, point: LatLng): Near {
  const p = toVec3(point.lat, point.lng);
  let best: Near = { owner, angle: Math.PI, at: p };
  for (const piece of atlas.parts[owner] ?? []) {
    if (holds(piece, point.lat, point.lng)) return { owner, angle: 0, at: p };
    const near = nearestOn(piece, p, best.angle);
    if (near && near.angle < best.angle) best = { owner, ...near };
  }
  return best;
}

/** Every country within an angle (radians) around a point, nearest first. */
export function around(atlas: Atlas, point: LatLng, limit: number): Near[] {
  const p = toVec3(point.lat, point.lng), found = new Map<number, Near>(), here = ownerAt(atlas, point);
  if (here >= 0) found.set(here, { owner: here, angle: 0, at: p });
  const span = limit / RAD;
  for (const piece of atlas.pieces) {
    if (piece.owner === here || point.lat < piece.south - span || point.lat > piece.north + span) continue;
    const near = nearestOn(piece, p, Math.min(limit, found.get(piece.owner)?.angle ?? limit));
    if (near && near.angle < (found.get(piece.owner)?.angle ?? limit)) found.set(piece.owner, { owner: piece.owner, ...near });
  }
  return [...found.values()].sort((a, b) => a.angle - b.angle);
}

export interface Middle extends LatLng { /** Degrees from here to the border. */ room: number }

/** The roomiest place of a country's largest piece: where its name stands and where the globe turns to. */
export function middleOf(atlas: Atlas, owner: number): Middle {
  const piece = atlas.parts[owner][0], room = (lat: number, lng: number) => (holds(piece, lat, wrapLng(lng)) ? nearestOn(piece, toVec3(lat, lng), Math.PI)!.angle / RAD : -1);
  let best = { lat: (piece.south + piece.north) / 2, lng: (piece.west + piece.east) / 2, room: -1 };
  let high = (piece.north - piece.south) / 2, wide = (piece.east - piece.west) / 2;
  for (const [steps, shrink] of [[9, 4], [3, 3], [3, 3], [3, 3]]) {
    const { lat, lng } = best;
    for (let i = -steps; i <= steps; i++) {
      for (let k = -steps; k <= steps; k++) {
        const y = lat + (high * i) / steps, x = lng + (wide * k) / steps, r = room(y, x);
        if (r > best.room) best = { lat: y, lng: x, room: r };
      }
    }
    high /= shrink; wide /= shrink;
  }
  if (best.room < 0) {
    // A thread of land without an inside: any corner will do.
    const c = piece.corners[0];
    return { ...toLatLng([c[0], c[1], c[2]]), room: 0 };
  }
  return { ...best, lng: wrapLng(best.lng) };
}

/** Radius in degrees of a circle as large as the country's largest piece. */
export const breadthOf = (atlas: Atlas, owner: number): number => Math.sqrt(atlas.parts[owner][0].size / Math.PI);

/** Largest angle in radians from a place to a corner of the country's main piece: how far a colour has to run. */
export function spanFrom(atlas: Atlas, owner: number, from: Vec3): number {
  let far = 1;
  for (const piece of atlas.parts[owner]) for (const c of piece.corners) for (let i = 0; i < c.length; i += 3) far = Math.min(far, dot(from, [c[i], c[i + 1], c[i + 2]]));
  return Math.acos(clamp(far, -1, 1));
}

/** One of eight directions as people say it on a map: north is up, the short way round. 0 is north, 2 east. */
export function wayTo(from: LatLng, to: LatLng): number {
  const dx = wrapLng(to.lng - from.lng) * Math.cos(((from.lat + to.lat) / 2) * RAD), dy = to.lat - from.lat;
  return (Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) + 8) % 8;
}
