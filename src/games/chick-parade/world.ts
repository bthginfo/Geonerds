import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { clamp, wrapLng, type LatLng } from "@/components/globe/math";
import { COUNTRIES, getCountryByCcn3 } from "@/data/countries";

/** The planet as data: outlines, a grid that knows the country under every point, and how crowded each region is. */

/** Four cells per degree. */
export const CELLS = 4;
export const GRID_W = 360 * CELLS, GRID_H = 180 * CELLS;
export const SEA = 255;
/** Key of the island where every parade ends. */
export const EASTER_ISLAND = "easter-island";
export const EASTER: LatLng = { lat: -27.12, lng: -109.35 };
/** The island is drawn this many times larger than it is, or nobody would find it. */
const EASTER_ZOOM = 54;
/** The real coast in thousandths of a degree from the middle (Natural Earth). */
const EASTER_COAST = [120, 27, 130, 16, 123, 2, 105, -10, 76, -15, 58, -25, 26, -28, 8, -33, -10, -47, -28, -55, -46, -57, -68, -72, -89, -81, -104, -67, -96, -50, -75, 21, -64, 36, -46, 51, -28, 61, -17, 58, 41, 34, 80, 20, 98, 27];

export type Line = [number, number][];
/** One piece of land. Longitudes run on past 180 instead of jumping, so every ring is closed and compact. */
export interface Piece { owner: number; rings: Line[] }
export interface World {
  /** Owner index to country code; empty for land without a country of its own in this app. */
  codes: string[];
  /** Owner index to one of the icing colours; neighbours differ. */
  tints: Uint8Array;
  pieces: Piece[];
  borders: Line[];
  coasts: Line[];
  owners: Uint8Array;
  /** Degrees from each cell to the next border or coast. */
  room: Float32Array;
}

const RAD = Math.PI / 180;

// ── How crowded a region is ──

const COLS = 121, ROWS = 61;
let crowd: Float32Array | null = null;

/** Fills a coarse grid once: many capitals close together mean small countries. */
function crowding(): Float32Array {
  if (crowd) return crowd;
  const places = COUNTRIES.filter((c) => c.independent && c.latlng && c.area > 2500).map((c) => ({ lat: c.latlng![0], lng: c.latlng![1], x: Math.cos(c.latlng![0] * RAD) }));
  crowd = new Float32Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row++) {
    const lat = -90 + row * 3, squeeze = Math.cos(lat * RAD);
    for (let col = 0; col < COLS; col++) {
      const lng = -180 + col * 3;
      let sum = 0;
      for (const p of places) {
        const dy = p.lat - lat;
        if (Math.abs(dy) > 28) continue;
        const dx = wrapLng(p.lng - lng) * Math.sqrt(squeeze * p.x), d2 = dx * dx + dy * dy;
        if (d2 < 784) sum += Math.exp(-d2 / 150);
      }
      crowd[row * COLS + col] = clamp(1.06 / (1 + 0.105 * sum), 0.3, 1);
    }
  }
  return crowd;
}

/**
 * Size of everything that moves at this place, 1 over oceans and big countries
 * and about 0.4 in Central Europe. Speed, distances and the camera follow it, so
 * the world seems to grow where countries are small.
 */
export function scaleAt(lat: number, lng: number): number {
  const grid = crowding(), x = clamp((wrapLng(lng) + 180) / 3, 0, COLS - 1.001), y = clamp((lat + 90) / 3, 0, ROWS - 1.001);
  const col = Math.floor(x), row = Math.floor(y), u = x - col, v = y - row, at = row * COLS + col;
  return (grid[at] * (1 - u) + grid[at + 1] * u) * (1 - v) + (grid[at + COLS] * (1 - u) + grid[at + COLS + 1] * u) * v;
}

// ── Outlines ──

/** Douglas-Peucker with a finer tolerance where countries are small. Keeps the ends. */
function simplify(points: Line): Line {
  const n = points.length;
  if (n < 5) return points;
  const keep = new Uint8Array(n), stack: [number, number][] = [];
  keep[0] = keep[n - 1] = 1;
  const closed = points[0][0] === points[n - 1][0] && points[0][1] === points[n - 1][1];
  if (closed) {
    // A loop has no length between its ends: cut it at the farthest point first.
    let far = 0, best = -1;
    for (let i = 1; i < n - 1; i++) { const d = Math.hypot(points[i][0] - points[0][0], points[i][1] - points[0][1]); if (d > best) { best = d; far = i; } }
    keep[far] = 1;
    stack.push([0, far], [far, n - 1]);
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
    if (at < 0 || worst < (0.1 * scaleAt(points[at][1], points[at][0])) ** 2) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  const kept = points.filter((_, i) => keep[i]);
  // A loop needs three corners.
  if (closed && kept.length < 4) { const step = Math.max(1, Math.floor((n - 1) / 3)); return [points[0], points[step], points[Math.min(n - 2, step * 2)], points[n - 1]]; }
  return dense(kept);
}

/** Borders along a parallel stay on it: long straight pieces get points in between. */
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
  for (let i = 1; i < ring.length; i++) sum += (ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]) * Math.cos(ring[i][1] * RAD);
  return Math.abs(sum) / 2;
}

/** Marks every cell whose middle lies inside the rings. */
function fill(owners: Uint8Array, rings: Line[], owner: number) {
  const rows = new Map<number, number[]>();
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
      if (ay === by) continue;
      const from = Math.max(0, Math.ceil((Math.min(ay, by) + 90) * CELLS - 0.5)), to = Math.min(GRID_H - 1, Math.floor((Math.max(ay, by) + 90) * CELLS - 0.5));
      for (let row = from; row <= to; row++) {
        const y = (row + 0.5) / CELLS - 90;
        if (y < Math.min(ay, by) || y >= Math.max(ay, by)) continue;
        const x = ax + ((bx - ax) * (y - ay)) / (by - ay), list = rows.get(row);
        if (list) list.push(x); else rows.set(row, [x]);
      }
    }
  }
  for (const [row, list] of rows) {
    list.sort((a, b) => a - b);
    for (let i = 0; i + 1 < list.length; i += 2) {
      for (let col = Math.ceil((list[i] + 180) * CELLS - 0.5); col < (list[i + 1] + 180) * CELLS - 0.5; col++) owners[row * GRID_W + (((col % GRID_W) + GRID_W) % GRID_W)] = owner;
    }
  }
}

/** Distance of every cell to the next one with another owner: two sweeps, each run twice around the date line. */
function distances(owners: Uint8Array): Float32Array {
  const room = new Float32Array(GRID_W * GRID_H).fill(1e3), cell = 1 / CELLS;
  for (let row = 0; row < GRID_H; row++) {
    for (let col = 0; col < GRID_W; col++) {
      const i = row * GRID_W + col, own = owners[i];
      if (own !== owners[row * GRID_W + ((col + 1) % GRID_W)] || own !== owners[row * GRID_W + ((col + GRID_W - 1) % GRID_W)] || (row > 0 && own !== owners[i - GRID_W]) || (row < GRID_H - 1 && own !== owners[i + GRID_W])) room[i] = cell / 2;
    }
  }
  const sweep = (down: boolean) => {
    for (let step = 0; step < GRID_H; step++) {
      const row = down ? step : GRID_H - 1 - step, before = down ? row - 1 : row + 1;
      const across = Math.max(0.02, Math.cos(((row + 0.5) / CELLS - 90) * RAD)) * cell, slant = Math.hypot(across, cell), base = row * GRID_W;
      if (before >= 0 && before < GRID_H) {
        const other = before * GRID_W;
        for (let col = 0; col < GRID_W; col++) {
          const west = other + ((col + GRID_W - 1) % GRID_W), east = other + ((col + 1) % GRID_W);
          room[base + col] = Math.min(room[base + col], room[other + col] + cell, room[west] + slant, room[east] + slant);
        }
      }
      for (let turn = 0; turn < GRID_W * 2; turn++) { const col = turn % GRID_W, i = base + col, west = base + ((col + GRID_W - 1) % GRID_W); if (room[west] + across < room[i]) room[i] = room[west] + across; }
      for (let turn = GRID_W * 2 - 1; turn >= 0; turn--) { const col = turn % GRID_W, i = base + col, east = base + ((col + 1) % GRID_W); if (room[east] + across < room[i]) room[i] = room[east] + across; }
    }
  };
  sweep(true);
  sweep(false);
  return room;
}

/** Icing colours: each country takes the one its neighbours use least. */
function paint(count: number, neighbours: number[][], colours: number): Uint8Array {
  const tints = new Uint8Array(count).fill(255), used = new Array<number>(colours).fill(0);
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => neighbours[b].length - neighbours[a].length);
  for (const i of order) {
    const near = new Array<number>(colours).fill(0);
    for (const j of neighbours[i]) if (tints[j] !== 255) near[tints[j]]++;
    let best = 0;
    for (let c = 1; c < colours; c++) if (near[c] < near[best] || (near[c] === near[best] && used[c] < used[best])) best = c;
    tints[i] = best;
    used[best]++;
  }
  return tints;
}

/** Turns the map file (countries-50m) into the planet. */
export function buildWorld(source: unknown, colours = 6): World {
  const raw = source as Topology, { transform } = raw;
  const arcs = raw.arcs.map((arc) => {
    let x = 0, y = 0;
    const points = arc.map(([dx, dy]): [number, number] => { if (!transform) return [dx, dy]; x += dx; y += dy; return [x * transform.scale[0] + transform.translate[0], y * transform.scale[1] + transform.translate[1]]; });
    return simplify(points);
  });
  const topology = { ...raw, arcs } as unknown as Topology;
  delete (topology as { transform?: unknown }).transform;
  const collection = feature(topology, topology.objects.countries) as unknown as GeoJSON.FeatureCollection;
  const codes: string[] = [], pieces: Piece[] = [], sizes: { piece: Piece; size: number }[] = [];
  collection.features.forEach((item, owner) => {
    codes[owner] = item.id === undefined ? "" : getCountryByCcn3(item.id)?.cca3 ?? "";
    const shape = item.geometry, polygons = shape.type === "Polygon" ? [shape.coordinates] : shape.type === "MultiPolygon" ? shape.coordinates : [];
    let largest = 0;
    const own = polygons.map((polygon) => {
      // The pole itself is a ring in the file. The coast around it is the outline we want.
      const rings = polygon.filter((ring) => ring.some(([, lat]) => lat > -89));
      const outer = unroll(rings[0]), piece = { owner, rings: [outer, ...rings.slice(1).map((ring) => unroll(ring, outer[0][0] + wrapLng(ring[0][0] - outer[0][0])))] };
      const size = areaOf(outer);
      largest = Math.max(largest, size);
      return { piece, size };
    });
    // Specks of land would only flicker, unless they are all a country has.
    for (const entry of own) if (entry.size > 0.03 || entry.size === largest) { pieces.push(entry.piece); sizes.push(entry); }
  });

  const island: Line = [];
  for (let i = 0; i <= EASTER_COAST.length; i += 2) {
    const k = i % EASTER_COAST.length;
    island.push([EASTER.lng + (EASTER_COAST[k] * EASTER_ZOOM) / 1000, EASTER.lat + (EASTER_COAST[k + 1] * EASTER_ZOOM) / 1000]);
  }
  const easter: Piece = { owner: codes.length, rings: [island] };
  codes.push(EASTER_ISLAND);
  pieces.push(easter);
  sizes.push({ piece: easter, size: areaOf(island) });

  const owners = new Uint8Array(GRID_W * GRID_H).fill(SEA);
  // Large pieces first, so that enclaves end up on top.
  for (const { piece } of sizes.sort((a, b) => b.size - a.size)) {
    const outer = piece.rings[0], end = outer[outer.length - 1], around = Math.abs(end[0] - outer[0][0]) > 300;
    fill(owners, around ? [[...outer, [end[0], -90], [outer[0][0], -90], outer[0]]] : piece.rings, piece.owner);
  }

  // Shared arcs are borders, the others coast.
  const users = new Map<number, Set<number>>(), touching: number[][] = codes.map(() => []);
  const visit = (entry: unknown, owner: number): void => {
    if (typeof entry === "number") { const arc = entry < 0 ? ~entry : entry; (users.get(arc) ?? users.set(arc, new Set()).get(arc)!).add(owner); } else if (Array.isArray(entry)) entry.forEach((part) => visit(part, owner));
  };
  (topology.objects.countries as unknown as { geometries: { arcs?: unknown }[] }).geometries.forEach((geometry, owner) => visit(geometry.arcs, owner));
  const borders: Line[] = [], coasts: Line[] = [island];
  const kept = new Set(pieces.flatMap((piece) => piece.rings.map((ring) => `${ring[0][0].toFixed(5)},${ring[0][1].toFixed(5)}`)));
  arcs.forEach((arc, index) => {
    const list = [...(users.get(index) ?? [])];
    if (!list.length || arc.every(([, lat]) => lat < -89)) return;
    const line = unroll(arc);
    if (list.length > 1) {
      borders.push(line);
      for (const a of list) for (const b of list) if (a !== b && !touching[a].includes(b)) touching[a].push(b);
      return;
    }
    const loop = arc[0][0] === arc[arc.length - 1][0] && arc[0][1] === arc[arc.length - 1][1];
    // Coasts of dropped specks go with them.
    if (loop && areaOf(line) <= 0.03 && !kept.has(`${arc[0][0].toFixed(5)},${arc[0][1].toFixed(5)}`)) return;
    coasts.push(line);
  });
  return { codes, tints: paint(codes.length, touching, colours), pieces, borders, coasts, owners, room: distances(owners) };
}

// ── Questions to the grid ──

export function cellAt(lat: number, lng: number): number {
  const row = clamp(Math.floor((lat + 90) * CELLS), 0, GRID_H - 1), col = Math.floor((wrapLng(lng) + 180) * CELLS) % GRID_W;
  return row * GRID_W + col;
}
export const cellMiddle = (cell: number): LatLng => ({ lat: (Math.floor(cell / GRID_W) + 0.5) / CELLS - 90, lng: ((cell % GRID_W) + 0.5) / CELLS - 180 });
export const isLand = (world: World, lat: number, lng: number) => world.owners[cellAt(lat, lng)] !== SEA;
/** Country code under a point, null for the sea. Land without a country gives an empty text. */
export function ownerAt(world: World, lat: number, lng: number): string | null {
  const owner = world.owners[cellAt(lat, lng)];
  return owner === SEA ? null : world.codes[owner];
}

export interface Spot extends LatLng { /** Degrees to the border. */ room: number }

/** The roomy places of every country, best first, thinned out to a handful each. */
export function roomySpots(world: World): Map<string, Spot[]> {
  const best = new Float32Array(world.codes.length);
  for (let i = 0; i < world.owners.length; i++) { const owner = world.owners[i]; if (owner !== SEA && world.room[i] > best[owner]) best[owner] = world.room[i]; }
  const lists: Spot[][] = world.codes.map(() => []);
  for (let i = 0; i < world.owners.length; i++) {
    const owner = world.owners[i];
    if (owner === SEA || world.room[i] < best[owner] * 0.72) continue;
    lists[owner].push({ ...cellMiddle(i), room: world.room[i] });
  }
  const spots = new Map<string, Spot[]>();
  lists.forEach((list, owner) => {
    if (!world.codes[owner] || !list.length) return;
    list.sort((a, b) => b.room - a.room || a.lat - b.lat || a.lng - b.lng);
    const picked: Spot[] = [];
    for (const spot of list) {
      if (picked.length >= 6) break;
      const apart = Math.max(1, best[owner] * 0.55);
      if (picked.every((other) => Math.hypot(other.lat - spot.lat, wrapLng(other.lng - spot.lng) * Math.cos(spot.lat * RAD)) > apart)) picked.push(spot);
    }
    spots.set(world.codes[owner], picked);
  });
  return spots;
}
