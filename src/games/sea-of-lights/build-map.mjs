/**
 * Writes map.json: the part of the Natural Earth map (public/geo) that the boards show, thinned out to what a screen can
 * display, plus the place of every lamp. Run after changing boards.ts:  node src/games/sea-of-lights/build-map.mjs
 *
 * The borders stay shared lines (TopoJSON arcs), so two countries touch in the picture exactly where they do in the source.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { geoAzimuthalEqualArea } from "d3-geo";
import { feature, mergeArcs } from "topojson-client";
import { BOARDS } from "./boards.ts";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(import.meta.url);
const countries = require("../../data/countries.json");
const source = JSON.parse(readFileSync(here("../../../public/geo/countries-50m.json"), "utf8"));
const waters = JSON.parse(readFileSync(here("../../../public/geo/waters.json"), "utf8"));

/** A large desktop screen: here the map has to look right at its largest. */
const SCREEN = [1100, 850];
/** Shapes of the free area, from a phone held upright to a wide monitor. */
const SHAPES = [0.5, 2.3];
/** Smallest detail in pixels of that screen, on the board and around it. */
const DETAIL = { border: 1, around: 2.2 };
/** Islands and enclaves below this area in square pixels are left out. */
const SPECK = 8;
const STEP = 1e-3;
const LAKES = ["Lake Victoria", "Lake Tanganyika", "Lake Albert", "Lake Malawi", "Lake Turkana", "Lake Chad", "Lago Titicaca", "Lago de Nicaragua", "Issyk-Kul", "Lake Tana"];
/** Islands whose colour would take sides, and land no board comes near. */
const DROPPED = new Set(["010", "238", "239"]);

const arcsOf = (geometry) => (geometry.type === "Polygon" ? [geometry.arcs] : geometry.arcs);
const code3 = new Map(countries.map((country) => [String(country.ccn3), country.cca3]));
/** Every point of an arc as longitude and latitude. */
const { scale, translate } = source.transform;
const lines = source.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
const ringOf = (arcs) => arcs.flatMap((index, k) => { const line = index < 0 ? [...lines[~index]].reverse() : lines[index]; return k ? line.slice(1) : line; });

const views = BOARDS.map((board) => {
  const [west, south, east, north] = board.frame, edge = [];
  for (let i = 0; i <= 8; i++) { const k = i / 8; edge.push([west + (east - west) * k, south], [west + (east - west) * k, north], [west, south + (north - south) * k], [east, south + (north - south) * k]); }
  const projection = geoAzimuthalEqualArea().rotate([-(west + east) / 2, -(south + north) / 2]).fitSize(SCREEN, { type: "MultiPoint", coordinates: edge });
  const points = edge.map(projection), xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const frame = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const width = frame[2] - frame[0], height = frame[3] - frame[1], shape = width / height;
  const wide = (width * Math.max(1, SHAPES[1] / shape) - width) / 2, tall = (height * Math.max(1, shape / SHAPES[0]) - height) / 2;
  return { board, projection, frame, seen: [frame[0] - wide - 20, frame[1] - tall - 20, frame[2] + wide + 20, frame[3] + tall + 20] };
});
const within = ([x, y], [left, top, right, bottom]) => x >= left && x <= right && y >= top && y <= bottom;
const areaOf = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0)) / 2;

/** Largest area of a ring in pixels on any board that shows it; 0 if none does. */
function largest(ring, boards) {
  let best = 0;
  for (const view of boards) {
    const points = ring.map(view.projection);
    if (points.some((p) => within(p, view.seen))) best = Math.max(best, areaOf(points));
  }
  return best;
}

/** The parts of a country that some screen shows. An enclave that is dropped also closes the hole around it. */
const kept = source.objects.countries.geometries.filter((geometry) => !DROPPED.has(geometry.id)).map((geometry) => {
  const code = code3.get(String(geometry.id));
  const own = views.filter((view) => view.board.codes.includes(code));
  const polygons = arcsOf(geometry).filter((rings) => largest(ringOf(rings[0]), code && own.length ? own : views) >= SPECK || rings[0].length > 6);
  return { code, member: own.length > 0, polygons };
});
/** Merging removes the borders between countries without a lamp, so that no line is drawn there. */
const land = mergeArcs(source, kept.flatMap(({ polygons }) => polygons.map((arcs) => ({ type: "Polygon", arcs }))));
const used = new Set();
const members = kept.filter(({ member }) => member).map(({ code, polygons }) => {
  const alive = polygons.map(([outer, ...holes]) => [outer, ...holes.filter((hole) => largest(ringOf(hole), views) >= SPECK)]);
  return { type: "MultiPolygon", id: code, arcs: alive };
});
land.arcs = land.arcs.map(([outer, ...holes]) => [outer, ...holes.filter((hole) => largest(ringOf(hole), views) >= SPECK)]).filter(([outer]) => outer.length > 6 || largest(ringOf(outer), views) >= SPECK);
for (const geometry of [...members, land]) for (const rings of geometry.arcs) for (const arcs of rings) for (const index of arcs) used.add(index < 0 ? ~index : index);

/** Visvalingam: how much area each point is worth; the ends never go. */
function worth(points) {
  const value = points.map(() => Infinity), left = points.map((_, i) => i - 1), right = points.map((_, i) => i + 1);
  const area = (i) => { const [a, b, c] = [points[left[i]], points[i], points[right[i]]]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; };
  const open = new Map();
  for (let i = 1; i < points.length - 1; i++) open.set(i, area(i));
  let floor = 0;
  while (open.size) {
    let pick = -1, least = Infinity;
    for (const [i, size] of open) if (size < least) { least = size; pick = i; }
    floor = Math.max(floor, least);
    value[pick] = floor;
    open.delete(pick);
    const [a, b] = [left[pick], right[pick]];
    right[a] = b; left[b] = a;
    if (open.has(a)) open.set(a, area(a));
    if (open.has(b)) open.set(b, area(b));
  }
  return value;
}

/** Thins a line to what the boards need that show it; far away only its rough course stays, to keep rings closed. */
function thin(line, edge) {
  const keep = new Set([0, line.length - 1]);
  for (const view of views) {
    const points = line.map(view.projection), seen = points.map((p) => within(p, view.seen));
    if (!seen.some(Boolean)) continue;
    const detail = edge(view) ? DETAIL.border : DETAIL.around, value = worth(points);
    points.forEach((_, i) => { if ((seen[i] || seen[i - 1] || seen[i + 1]) && value[i] >= detail * detail) keep.add(i); });
  }
  if (line.length > 3) { const rough = worth(line); rough.forEach((value, i) => { if (value > 4) keep.add(i); }); }
  // A closed line needs three corners.
  if (line.length > 3 && keep.size < 4 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1]) for (const share of [1 / 3, 2 / 3]) keep.add(Math.round((line.length - 1) * share));
  return [...keep].sort((a, b) => a - b).map((i) => line[i]);
}
const pack = (line) => { let x = 0, y = 0; return line.map(([lng, lat]) => { const u = Math.round(lng / STEP), v = Math.round(lat / STEP), step = [u - x, v - y]; x = u; y = v; return step; }).filter((step, i) => i === 0 || step[0] || step[1]); };

const owners = new Map();
for (const { id, arcs } of members) for (const rings of arcs) for (const ring of rings) for (const index of ring) { const key = index < 0 ? ~index : index; owners.set(key, [...(owners.get(key) ?? []), id]); }
const order = [...used].sort((a, b) => a - b), place = new Map(order.map((index, i) => [index, i]));
const renumber = (geometry) => ({ ...geometry, arcs: geometry.arcs.map((rings) => rings.map((ring) => ring.map((index) => (index < 0 ? ~place.get(~index) : place.get(index))))) });
const packed = order.map((index) => pack(thin(lines[index], (view) => (owners.get(index) ?? []).some((id) => view.board.codes.includes(id)))));

const lakes = waters.filter((water) => LAKES.includes(water.name)).map((water) => {
  const [ring] = water.geometry.type === "Polygon" ? water.geometry.coordinates : water.geometry.coordinates[0];
  packed.push(pack(thin(ring, () => false)));
  return { type: "Polygon", arcs: [[packed.length - 1]] };
});

const topology = {
  type: "Topology",
  transform: { scale: [STEP, STEP], translate: [0, 0] },
  objects: { countries: { type: "GeometryCollection", geometries: members.map(renumber) }, land: { type: "GeometryCollection", geometries: [renumber(land)] }, lakes: { type: "GeometryCollection", geometries: lakes } },
  arcs: packed,
};

/* The lamp stands where a country is widest inside the frame. */
const cut = (ring, box) => [[0, box[0], 1], [0, box[2], -1], [1, box[1], 1], [1, box[3], -1]].reduce((points, [axis, at, sign]) => points.flatMap((p, i) => {
  const q = points[(i + 1) % points.length], inP = (p[axis] - at) * sign >= 0, inQ = (q[axis] - at) * sign >= 0, k = (at - p[axis]) / (q[axis] - p[axis]);
  return [...(inP ? [p] : []), ...(inP !== inQ ? [[p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]] : [])];
}), ring);
function depth(rings, x, y) {
  let inside = false, best = Infinity;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay;
    if ((ay > y) !== (by > y) && x < (dx * (y - ay)) / dy + ax) inside = !inside;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
  }
  return Math.sqrt(best) * (inside ? 1 : -1);
}
function widest(rings) {
  const xs = rings.flatMap((ring) => ring.map((p) => p[0])), ys = rings.flatMap((ring) => ring.map((p) => p[1]));
  const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const cell = (x, y, half) => { const room = depth(rings, x, y); return { x, y, half, room, limit: room + half * Math.SQRT2 }; };
  const size = Math.max(4, Math.min(right - left, bottom - top)) / 2, cells = [];
  for (let x = left; x < right; x += size) for (let y = top; y < bottom; y += size) cells.push(cell(x + size / 2, y + size / 2, size / 2));
  let best = cells[0];
  while (cells.length) {
    cells.sort((a, b) => a.limit - b.limit);
    const next = cells.pop(), half = next.half / 2;
    if (next.room > best.room) best = next;
    if (next.limit - best.room < 0.4) break;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cells.push(cell(next.x + sx * half, next.y + sy * half, half));
  }
  return best;
}
const shapes = new Map(feature(topology, topology.objects.countries).features.map((shape) => [shape.id, shape.geometry.coordinates]));
const lamps = Object.fromEntries(views.map(({ board, projection, frame }) => {
  const margin = 0.03 * Math.max(frame[2] - frame[0], frame[3] - frame[1]), box = [frame[0] + margin, frame[1] + margin, frame[2] - margin, frame[3] - margin];
  return [board.id, board.codes.map((code) => {
    const rings = shapes.get(code).flat().map((ring) => cut(ring.slice(1).map(projection), box)).filter((ring) => ring.length > 2);
    const { x, y } = widest(rings);
    return projection.invert([x, y]).map((value) => Number(value.toFixed(3)));
  })];
}));

const points = packed.reduce((sum, arc) => sum + arc.length, 0);
writeFileSync(here("map.json"), `${JSON.stringify({ lamps, topology })}\n`);
console.log(`${BOARDS.length} boards, ${members.length} countries, ${land.arcs.length} pieces of land, ${packed.length} lines, ${points} points`);
