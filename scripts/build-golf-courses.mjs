#!/usr/bin/env node
/**
 * Builds the courses for "Country Golf": public/golf/<cca3>.json and the hole
 * list src/games/country-golf/holes.json. proofs.json next to it holds strokes
 * that finish each hole; the tests replay them.
 *
 * Usage (Node 22.18 or newer, it runs the game's own TypeScript physics):
 *   node scripts/build-golf-courses.mjs shapes <work> [ESP,FRA …]   shapes, relief, cities
 *   node scripts/build-golf-courses.mjs holes <work> [ESP,FRA …]    picks holes, plays them, sets par
 *   node scripts/build-golf-courses.mjs index <work>                writes holes.json and proofs.json, checks sizes
 *   node scripts/build-golf-courses.mjs world <work> [ESP,FRA …]    only renews the land around the maps (part of shapes)
 * <work> keeps downloads: ne_10m_lakes.geojson from
 * https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson
 * and the elevation tiles, which the script fetches itself.
 *
 * Borders: the game's own public/geo/countries-10m.json (Natural Earth, public domain).
 * Cities: src/data/country-cities.json (Natural Earth, public domain).
 * Lakes: Natural Earth 1:10m lakes (public domain).
 * Heights: Terrain Tiles on AWS (Mapzen/Tilezen Joerd). Only zoom levels made
 * of GMTED2010, SRTM and ETOPO1 are accepted; the script checks the source
 * header of every tile. Credit shown in the game: GMTED2010 and SRTM courtesy of
 * the U.S. Geological Survey, ETOPO1 by the U.S. National Oceanic and
 * Atmospheric Administration.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import sharp from "sharp";
import { feature, merge, mesh } from "topojson-client";
import { geoAzimuthalEqualArea, geoArea, geoCentroid, geoContains, geoDistance, geoPath } from "d3-geo";
import * as physics from "../src/games/country-golf/physics.ts";
import { createBot } from "../src/games/country-golf/bot.ts";

const { CUP_R, MAX_STROKES, WATER, buildCourse, clearance, encodeHeights, encodeRing, groundAt, heightAt } = physics;
const { playLikeAPerson, solve, wayFrom, wayTo } = createBot(physics);

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = path.join(ROOT, "public/golf");
const EARTH_KM = 6371.0088;

/**
 * The courses. `known` is how familiar the country is (1 most people, 2, 3).
 * `look` picks the colours, see terrain.ts. `keep` limits a country to a box
 * [west, south, east, north] when far-flung islands would shrink it, `on` puts
 * the course on the landmass that holds this city, `towns` limits the cities,
 * `width` is the least width of a long thin country instead of MIN_WIDTH,
 * `must` names cities on narrow land that may move further from the shore than
 * others, `first` ranks a city higher than its size does, `skip` drops suburbs,
 * districts and places whose size is wrong in the source.
 */
const COURSES = {
  ESP: { known: 1, keep: [-10, 35.8, 5, 44.5] }, PRT: { known: 1, keep: [-10, 36.5, -6, 42.5], must: ["Lisbon"] }, FRA: { known: 1, keep: [-6, 41, 10, 51.5] }, DEU: { known: 1, first: ["Cologne", "Hamburg", "Munich"] },
  ITA: { known: 1 }, GBR: { known: 1 }, IRL: { known: 2 }, ISL: { known: 2, look: "north" }, NOR: { known: 1, look: "north", keep: [3, 57, 32, 72], skip: ["Bærum"] }, SWE: { known: 1, look: "north" }, FIN: { known: 2, look: "north" },
  POL: { known: 1 }, CZE: { known: 2 }, AUT: { known: 1 }, CHE: { known: 1, must: ["Basel"] }, HUN: { known: 2 }, ROU: { known: 2 }, GRC: { known: 1 }, HRV: { known: 2 }, NLD: { known: 1, keep: [3, 50, 8, 54] },
  EGY: { known: 1, look: "desert" }, MAR: { known: 2, look: "steppe", towns: [-14, 27.8, 0, 37] }, TUN: { known: 2, look: "desert" }, NGA: { known: 2, look: "tropic" }, GHA: { known: 3, look: "tropic" }, ETH: { known: 3, look: "steppe" }, KEN: { known: 2, look: "steppe", skip: ["Kendu Bay"] }, TZA: { known: 2, look: "steppe" },
  ZAF: { known: 1, look: "steppe", keep: [15, -35, 34, -21] }, MDG: { known: 2, look: "tropic" }, NAM: { known: 3, look: "desert" },
  TUR: { known: 1, look: "steppe", must: ["Istanbul"] }, IRN: { known: 2, look: "desert" }, SAU: { known: 2, look: "desert" }, OMN: { known: 3, look: "desert" }, IND: { known: 1, look: "tropic", keep: [68, 7, 98, 36], skip: ["Amaravati"] }, PAK: { known: 2, look: "steppe", skip: ["Saidu Sharif"] }, NPL: { known: 3 }, LKA: { known: 2, look: "tropic", must: ["Jaffna"] },
  THA: { known: 1, look: "tropic", skip: ["Samut Prakan", "Nonthaburi"] }, VNM: { known: 2, look: "tropic" }, PHL: { known: 2, look: "tropic", on: "Manila", keep: [119, 12, 125, 19], skip: ["Pasay"] }, IDN: { known: 2, look: "tropic", on: "Jakarta", keep: [105, -9, 115.2, -5.5] },
  JPN: { known: 1, keep: [129, 30, 146, 46] }, KOR: { known: 1 }, CHN: { known: 1 }, MNG: { known: 3, look: "steppe" }, KAZ: { known: 3, look: "steppe" },
  USA: { known: 1, keep: [-125, 24, -66, 50] }, CAN: { known: 1, look: "north" }, MEX: { known: 1, look: "steppe", must: ["Tijuana"] }, CRI: { known: 3, look: "tropic", keep: [-87, 8, -82, 12] }, CUB: { known: 1, look: "tropic" },
  COL: { known: 2, look: "tropic", keep: [-80, -5, -66, 13] }, VEN: { known: 2, look: "tropic" }, ECU: { known: 2, look: "tropic", keep: [-82, -6, -74, 2] }, PER: { known: 1, look: "tropic" }, BOL: { known: 2, look: "tropic" }, BRA: { known: 1, look: "tropic", keep: [-75, -34, -34, 6] },
  URY: { known: 3 }, ARG: { known: 1 }, CHL: { known: 1, keep: [-76, -56, -66, -17], width: 60 },
  AUS: { known: 1, look: "desert", keep: [112, -45, 154, -10] }, NZL: { known: 1, keep: [166, -48, 179, -34], must: ["Auckland"], skip: ["Manukau City", "Waitakere City", "North Shore"] }, PNG: { known: 3, look: "tropic", keep: [140, -12, 151.2, -2] },
};

/** Land of the country itself, in square units. Every country becomes about as large as the others. */
const TARGET_AREA = 60000;
/** Long thin countries are drawn larger, so that there is room to putt. */
const MIN_WIDTH = 78;
const RELIEF_STEP = 1.5;
/** Raster cells per unit while shapes are cleaned up. */
const Q = 3;

const topo = JSON.parse(readFileSync(path.join(ROOT, "public/geo/countries-10m.json"), "utf8"));
const countries = JSON.parse(readFileSync(path.join(ROOT, "src/data/countries.json"), "utf8"));
const cityData = JSON.parse(readFileSync(path.join(ROOT, "src/data/country-cities.json"), "utf8")).countries;
const byCca3 = new Map(countries.map((c) => [c.cca3, c])), byCcn3 = new Map(countries.map((c) => [String(c.ccn3), c]));
/** Same companions as src/lib/geo-companions.ts. */
const COMPANIONS = { "196": ["N. Cyprus", "Cyprus U.N. Buffer Zone", "Dhekelia", "Akrotiri"], "706": ["Somaliland"], "192": ["USNB Guantanamo Bay"], "398": ["Baikonur"] };
const geometries = topo.objects.countries.geometries;
const companionOf = new Map(Object.entries(COMPANIONS).flatMap(([id, names]) => names.map((name) => [name, id])));
const ownerOf = (g) => (g.id != null ? String(g.id) : companionOf.get(g.properties?.name) ?? `x:${g.properties?.name}`);

const inBox = ([west, south, east, north], [lng, lat]) => lng >= west && lng <= east && lat >= south && lat <= north;
/** Polygons with the right winding: some small atolls in the source are inside out and would cover the globe. */
const asPolygons = (geometry) => (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates).map((p) => (geoArea({ type: "Polygon", coordinates: p }) > 2 * Math.PI ? p.map((ring) => [...ring].reverse()) : p));
const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return a / 2; };

/** Distance in cells to the nearest cell where `from` is set, up to `cap`. */
function distanceField(from, cols, rows, cap) {
  const d = new Float32Array(cols * rows).fill(cap), side = 1, diagonal = 1.4142;
  for (let i = 0; i < d.length; i++) if (from[i]) d[i] = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x;
    if (d[i] === 0) continue;
    let best = d[i];
    if (x) best = Math.min(best, d[i - 1] + side);
    if (y) {
      best = Math.min(best, d[i - cols] + side);
      if (x) best = Math.min(best, d[i - cols - 1] + diagonal);
      if (x < cols - 1) best = Math.min(best, d[i - cols + 1] + diagonal);
    }
    d[i] = best;
  }
  for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
    const i = y * cols + x;
    if (d[i] === 0) continue;
    let best = d[i];
    if (x < cols - 1) best = Math.min(best, d[i + 1] + side);
    if (y < rows - 1) {
      best = Math.min(best, d[i + cols] + side);
      if (x < cols - 1) best = Math.min(best, d[i + cols + 1] + diagonal);
      if (x) best = Math.min(best, d[i + cols - 1] + diagonal);
    }
    d[i] = best;
  }
  return d;
}

function gaussian(field, w, h, sigma) {
  const radius = Math.ceil(sigma * 3), kernel = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((a, b) => a + b, 0), k = kernel.map((v) => v / sum), tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -radius; i <= radius; i++) s += k[i + radius] * field[y * w + Math.max(0, Math.min(w - 1, x + i))]; tmp[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -radius; i <= radius; i++) s += k[i + radius] * tmp[Math.max(0, Math.min(h - 1, y + i)) * w + x]; out[y * w + x] = s; }
  return out;
}

/** Closed iso lines at 0 of a field sampled at cell centres, as flat rings in cells. */
function contours(field, w, h) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : field[y * w + x]);
  const segments = new Map(), key = (x, y) => `${x},${y}`;
  const mix = (a, b) => a / (a - b);
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1);
    const code = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
    if (code === 0 || code === 15) continue;
    const T = () => ({ k: key(2 * x + 1, 2 * y), p: [x + mix(a, b), y] }), R = () => ({ k: key(2 * x + 2, 2 * y + 1), p: [x + 1, y + mix(b, c)] });
    const B = () => ({ k: key(2 * x + 1, 2 * y + 2), p: [x + mix(d, c), y + 1] }), L = () => ({ k: key(2 * x, 2 * y + 1), p: [x, y + mix(a, d)] });
    const add = (from, to) => segments.set(from.k, { to: to.k, p: from.p });
    // Land lies to the left of the direction of travel.
    switch (code) {
      case 1: add(B(), L()); break; case 2: add(R(), B()); break; case 3: add(R(), L()); break; case 4: add(T(), R()); break;
      case 5: add(B(), L()); add(T(), R()); break; case 6: add(T(), B()); break; case 7: add(T(), L()); break;
      case 8: add(L(), T()); break; case 9: add(B(), T()); break; case 10: add(L(), T()); add(R(), B()); break;
      case 11: add(R(), T()); break; case 12: add(L(), R()); break; case 13: add(B(), R()); break; case 14: add(L(), B()); break;
    }
  }
  const rings = [];
  while (segments.size) {
    const [start] = segments.keys();
    const ring = [];
    let at_ = start;
    while (segments.has(at_)) { const s = segments.get(at_); segments.delete(at_); ring.push(s.p); at_ = s.to; }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

function simplify(points, tolerance) {
  if (points.length < 5) return points;
  // Start a closed ring at its two most distant points.
  let far = 0, best = -1;
  points.forEach((p, i) => { const d = Math.hypot(p[0] - points[0][0], p[1] - points[0][1]); if (d > best) { best = d; far = i; } });
  const keep = new Uint8Array(points.length + 1); keep[0] = 1; keep[far] = 1; keep[points.length] = 1;
  const at = (i) => points[i % points.length];
  const walk = (from, to) => {
    const stack = [[from, to]];
    while (stack.length) {
      const [a, b] = stack.pop(), [ax, ay] = at(a), [bx, by] = at(b), length = Math.hypot(bx - ax, by - ay) || 1e-9;
      let worst = 0, index = -1;
      for (let i = a + 1; i < b; i++) {
        const [px, py] = at(i), d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
        if (d > worst) { worst = d; index = i; }
      }
      if (worst > tolerance) { keep[index] = 1; stack.push([a, index], [index, b]); }
    }
  };
  walk(0, far); walk(far, points.length);
  return points.filter((_, i) => keep[i]);
}

const tileCache = new Map();
async function tile(work, z, x, y) {
  const n = 2 ** z, id = `${z}-${((x % n) + n) % n}-${y}`;
  if (tileCache.has(id)) return tileCache.get(id);
  const file = path.join(work, "tiles", `${id}.png`);
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${id.replaceAll("-", "/")}.png`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const sources = response.headers.get("x-amz-meta-x-imagery-sources") ?? "";
    const odd = sources.split(",").map((s) => s.trim().split("/")[0]).filter((s) => s && !["gmted", "srtm", "etopo1"].includes(s));
    if (odd.length) throw new Error(`${url} needs another credit: ${[...new Set(odd)]}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const metres = new Float32Array(info.width * info.height);
  for (let i = 0; i < metres.length; i++) metres[i] = data[i * 3] * 256 + data[i * 3 + 1] + data[i * 3 + 2] / 256 - 32768;
  tileCache.set(id, metres);
  return metres;
}

const sides = ([[x0, y0], [x1, y1]]) => [x1 - x0, y1 - y0];

/** What belongs to a course, and how it lies on the map. */
function frameOf(id) {
  const spec = COURSES[id], country = byCca3.get(id), ccn3 = String(country.ccn3);
  const own = geometries.filter((g) => ownerOf(g) === ccn3);
  if (!own.length) throw new Error(`${id}: no outline`);
  const all = asPolygons(merge(topo, own));
  let polygons = [...all];
  if (spec.keep) polygons = polygons.filter((p) => inBox(spec.keep, geoCentroid({ type: "Polygon", coordinates: p })));
  polygons.sort((a, b) => geoArea({ type: "Polygon", coordinates: b }) - geoArea({ type: "Polygon", coordinates: a }));
  const cities = cityData[id];
  let main = polygons[0];
  if (spec.on) {
    const city = cities.find((c) => c.n === spec.on);
    if (!city) throw new Error(`${id}: no city ${spec.on}`);
    main = polygons.find((p) => geoContains({ type: "Polygon", coordinates: p }, [city.lo, city.la])) ?? polygons.map((p) => ({ p, d: Math.min(...p[0].map((q) => geoDistance(q, [city.lo, city.la]))) })).sort((a, b) => a.d - b.d)[0].p;
  }
  const areaOf = (p) => geoArea({ type: "Polygon", coordinates: p }), areaKm = areaOf(main) * EARTH_KM ** 2;
  const mainShape = { type: "MultiPolygon", coordinates: polygons.filter((p) => p === main || areaOf(p) >= areaOf(main) * 0.02) };
  const [lng0, lat0] = geoCentroid(mainShape);
  const flat = geoAzimuthalEqualArea().rotate([-lng0, -lat0]).translate([0, 0]).scale(EARTH_KM);
  const [[bx0, by0], [bx1, by1]] = geoPath(flat).bounds(mainShape);
  const bw = bx1 - bx0, bh = by1 - by0;
  let km = Math.sqrt(areaKm / TARGET_AREA);
  km = Math.min(km, areaKm / Math.max(...sides(geoPath(flat).bounds({ type: "Polygon", coordinates: main }))) / (spec.width ?? MIN_WIDTH));
  // Everything the camera can ever show: the landmass and enough around it for tall and wide screens.
  const cw = bw / km, ch = bh / km, margin = 46;
  const h = Math.round(Math.max(ch + margin * 2, Math.min(760, (cw + margin * 2) * 1.55))), w = Math.round(Math.max(cw + margin * 2, Math.min(980, (ch + margin * 2) * 1.75, 950000 / h)));
  const project = geoAzimuthalEqualArea().rotate([-lng0, -lat0]).scale(EARTH_KM / km).translate([w / 2 - (bx0 + bx1) / 2 / km, h / 2 - (by0 + by1) / 2 / km]).clipAngle(80);
  return { spec, ccn3, all, polygons, cities, project, km, w, h, cw, ch, lat0, view: [bx0, by0, bx1, by1].map((v, i) => Math.round(v / km + (i % 2 ? h / 2 - (by0 + by1) / 2 / km : w / 2 - (bx0 + bx1) / 2 / km))) };
}

const lakesIn = (work) => JSON.parse(readFileSync(path.join(work, "ne_10m_lakes.geojson"), "utf8")).features.filter((f) => f.geometry && f.properties.scalerank <= 7);
let allLand = null;
/** Coarse outlines of the land around the map, as far as a very wide or a very tall screen can see. */
function landAround({ project, w, h, cw, ch }, lakes) {
  allLand ??= { type: "MultiPolygon", coordinates: asPolygons(merge(topo, geometries)) };
  const wide = Math.max(w, Math.min(5200, Math.max(1100, ch * 3.6))), high = Math.max(h, Math.min(3400, Math.max(640, cw * 2.7, ch * 2.1)));
  const box = [(w - wide) / 2, (h - high) / 2, (w + wide) / 2, (h + high) / 2].map(Math.round), tolerance = Math.min(8, Math.max(1.8, Math.max(wide, high * 1.5) / 600));
  // Cut a little outside, so that the cuts themselves are never seen.
  const draw = geoPath(project.clipExtent([[box[0] - 60, box[1] - 60], [box[2] + 60, box[3] + 60]])).digits(1);
  const ringsOf = (shape, least) => (draw(shape) ?? "").split("M").filter(Boolean).map((part) => part.replace("Z", "").split("L").map((p) => p.split(",").map(Number))).filter((ring) => Math.abs(ringArea(ring.flat())) >= least);
  // The map itself covers its middle, straight lines will do there.
  const covered = ([x, y]) => x > 156 && y > 156 && x < w - 156 && y < h - 156;
  const rings = [...ringsOf(allLand, (3 * tolerance) ** 2), ...lakes.flatMap((lake) => ringsOf(lake, (6 * tolerance) ** 2))]
    .map((ring) => simplify(ring.filter((p, i) => !covered(p) || !covered(ring.at(i - 1)) || !covered(ring[(i + 1) % ring.length])), tolerance)).filter((ring) => ring.length >= 4);
  project.clipExtent(null);
  return { box, rings: rings.map((ring) => encodeRing(ring.flat().map((v) => v / 8))) };
}

async function buildShape(work, id) {
  const frame = frameOf(id), { spec, ccn3, all, polygons, cities, project, km, w, h, cw, ch, lat0, view } = frame, lakes = lakesIn(work);
  // The rasters: own land, other land, lakes. Everything a little larger than the frame so that edges stay straight.
  const pad = 8, W = (w + pad * 2) * Q, H = (h + pad * 2) * Q;
  const raster = async (d) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><g transform="scale(${Q}) translate(${pad},${pad})"><path d="${d}" fill="#fff" fill-rule="evenodd"/></g></svg>`;
    const data = await sharp(Buffer.from(svg), { unlimited: true, limitInputPixels: false }).greyscale().raw().toBuffer();
    return Float32Array.from(data, (v) => v / 255);
  };
  const draw = geoPath(project).digits(2);
  const others = geometries.filter((g) => ownerOf(g) !== ccn3);
  // Islands of the same country that were left out by `keep` still show up as other land when they are in the frame.
  const left = all.filter((p) => !polygons.includes(p));
  const lakePath = lakes.map((f) => draw(f) ?? "").join("");
  const [ownRaw, otherRaw, lakeRaw] = await Promise.all([
    raster(draw({ type: "MultiPolygon", coordinates: polygons })),
    raster((draw({ type: "MultiPolygon", coordinates: asPolygons(merge(topo, others)) }) ?? "") + (left.length ? draw({ type: "MultiPolygon", coordinates: left }) ?? "" : "")),
    raster(lakePath || "M0 0"),
  ]);
  const n = W * H;
  // Narrow inlets and fjords disappear, wide ones stay: grow the land by 2.4 units and shrink it again.
  const solid = new Uint8Array(n); for (let i = 0; i < n; i++) solid[i] = ownRaw[i] + otherRaw[i] >= 0.5 ? 1 : 0;
  const grow = 2.4 * Q, toLand = distanceField(solid, W, H, 1e4), sea = new Uint8Array(n);
  for (let i = 0; i < n; i++) sea[i] = toLand[i] > grow ? 1 : 0;
  const toSea = distanceField(sea, W, H, 1e4), closed = new Float32Array(n);
  for (let i = 0; i < n; i++) closed[i] = solid[i] || toSea[i] > grow ? 1 : 0;
  // Lakes: only broad ones, without their arms.
  const lake = new Uint8Array(n), dry = new Uint8Array(n); for (let i = 0; i < n; i++) { lake[i] = lakeRaw[i] >= 0.5 ? 1 : 0; dry[i] = 1 - lake[i]; }
  const inLake = distanceField(dry, W, H, 1e4), core = new Uint8Array(n); for (let i = 0; i < n; i++) core[i] = inLake[i] > 2.2 * Q ? 1 : 0;
  const toCore = distanceField(core, W, H, 1e4); for (let i = 0; i < n; i++) if (lake[i] && toCore[i] <= 2.6 * Q) closed[i] = 0;
  const land = gaussian(closed, W, H, 0.9 * Q), ownBlur = gaussian(ownRaw, W, H, 0.9 * Q), otherBlur = gaussian(otherRaw, W, H, 0.9 * Q);
  const ownField = new Float32Array(n), otherField = new Float32Array(n), mine = new Uint8Array(n);
  // Land gained by closing goes to whoever is nearer.
  const ownSolid = new Uint8Array(n), otherSolid = new Uint8Array(n);
  for (let i = 0; i < n; i++) { ownSolid[i] = ownRaw[i] > otherRaw[i] && ownRaw[i] > 0.3 ? 1 : 0; otherSolid[i] = otherRaw[i] >= ownRaw[i] && otherRaw[i] > 0.3 ? 1 : 0; }
  const dOwn = distanceField(ownSolid, W, H, 1e4), dOther = distanceField(otherSolid, W, H, 1e4);
  for (let i = 0; i < n; i++) {
    const both = ownBlur[i] + otherBlur[i], lead = both > 0.25 ? (ownBlur[i] - otherBlur[i]) / both : Math.max(-1, Math.min(1, (dOther[i] - dOwn[i]) / Q));
    ownField[i] = Math.min(land[i] - 0.5, lead * 0.5);
    otherField[i] = Math.min(land[i] - 0.5, -lead * 0.5);
    mine[i] = ownField[i] > 0 ? 1 : 0;
  }
  const toUnits = (ring) => ring.map(([x, y]) => [(x + 0.5) / Q - pad, (y + 0.5) / Q - pad]);
  const clampFrame = (ring) => ring.map(([x, y]) => [Math.max(-6, Math.min(w + 6, x)), Math.max(-6, Math.min(h + 6, y))]);
  const finish = (field, minArea, tolerance) => contours(field, W, H).map(toUnits).map((r) => simplify(clampFrame(r), tolerance)).filter((r) => r.length >= 4 && Math.abs(ringArea(r.flat())) >= minArea).sort((a, b) => Math.abs(ringArea(b.flat())) - Math.abs(ringArea(a.flat())));
  // Small islands may stay, small lakes would only be potholes.
  const outlines = finish(ownField, 16, 0.32), turn = Math.sign(ringArea(outlines[0].flat()));
  const landRings = outlines.filter((r) => Math.sign(ringArea(r.flat())) === turn || Math.abs(ringArea(r.flat())) >= 90), nearRings = finish(otherField, 40, 0.7);

  // A stretch of the outline is a fence where other land lies behind it.
  const fence = landRings.map((ring) => {
    const m = ring.length, area = ringArea(ring.flat()), side = area > 0 ? 1 : -1, flags = [];
    for (let i = 0; i < m; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % m], length = Math.hypot(bx - ax, by - ay) || 1, nx = ((by - ay) / length) * side, ny = (-(bx - ax) / length) * side;
      let votes = 0;
      for (const [t, out] of [[0.5, 1.4], [0.5, 2.4], [0.2, 1.8], [0.8, 1.8]]) {
        // Try both sides: whichever is not our own land.
        for (const s of [1, -1]) {
          const px = ax + (bx - ax) * t + nx * out * s, py = ay + (by - ay) * t + ny * out * s, i2 = Math.round((py + pad) * Q - 0.5) * W + Math.round((px + pad) * Q - 0.5);
          if (px < -4 || py < -4 || px > w + 4 || py > h + 4) { votes += 0.5; continue; }
          if (!mine[i2]) { votes += otherField[i2] > 0 ? 1 : -1; break; }
        }
      }
      flags.push({ on: votes > 0, length });
    }
    // Very short interruptions are noise.
    const smooth = (value, limit) => {
      for (let i = 0; i < m; i++) if (flags[i].on === value && flags[(i + m - 1) % m].on !== value) {
        let len = 0, j = i; while (flags[j % m].on === value && j < i + m) { len += flags[j % m].length; j++; }
        if (len < limit) for (let k = i; k < j; k++) flags[k % m].on = !value;
      }
    };
    // Neither are shores too short to be seen as one: the fence runs on.
    smooth(false, 24); smooth(true, 5);
    if (flags.every((f) => f.on)) return [0, m];
    const runs = [];
    for (let i = 0; i < m; i++) if (flags[i].on && !flags[(i + m - 1) % m].on) { let j = i; while (flags[j % m].on) j++; runs.push(i, j); }
    return runs;
  });

  // Borders between the other countries, for orientation.
  const lineSet = mesh(topo, topo.objects.countries, (a, b) => a !== b && ownerOf(a) !== ownerOf(b) && ownerOf(a) !== ccn3 && ownerOf(b) !== ccn3);
  const lines = [];
  const projected = geoPath(project.clipExtent([[-4, -4], [w + 4, h + 4]])).digits(2)(lineSet) ?? "";
  project.clipExtent(null);
  for (const part of projected.split("M").filter(Boolean)) {
    const points = part.replace("Z", "").split("L").map((p) => p.split(",").map(Number));
    const open = openSimplify(points, 0.9);
    if (open.length > 1 && open.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - open[i - 1][0], p[1] - open[i - 1][1]) : 0), 0) > 6) lines.push(open);
  }

  // Names of the neighbours at the widest spot that is in the frame.
  const neighbours = [];
  for (const g of others) {
    const other = byCcn3.get(ownerOf(g));
    if (!other || g.id == null) continue;
    const shape = { type: "MultiPolygon", coordinates: asPolygons(feature(topo, g).geometry) }, d = draw(shape); if (!d) continue;
    const [[x0, y0], [x1, y1]] = draw.bounds(shape);
    if (x1 > 14 && y1 > 14 && x0 < w - 14 && y0 < h - 14) neighbours.push({ id: other.cca3, d });
  }
  const colours = neighbours.map(({ d }, i) => `<path d="${d}" fill="rgb(${i + 1},0,0)" fill-rule="evenodd"/>`).join("");
  const labels = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><g shape-rendering="crispEdges" transform="scale(${Q}) translate(${pad},${pad})">${colours}</g></svg>`), { unlimited: true, limitInputPixels: false }).removeAlpha().extractChannel(0).raw().toBuffer();
  const rim = new Uint8Array(n), edge = (pad + 6) * Q;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    rim[i] = x < edge || y < edge || x > W - edge || y > H - edge || !labels[i] || otherField[i] <= 0 || labels[i] !== labels[i + 1] || labels[i] !== labels[i + W] ? 1 : 0;
  }
  const deep = distanceField(rim, W, H, 1e4), best = neighbours.map(() => ({ d: 0, at: 0 }));
  for (let i = 0; i < n; i++) { const b = labels[i] && best[labels[i] - 1]; if (b && deep[i] > b.d) { b.d = deep[i]; b.at = i; } }
  const names = best.map(({ d, at }, i) => [neighbours[i].id, Math.round((at % W) / Q - pad), Math.round(Math.floor(at / W) / Q - pad), d / Q]).filter((name) => name[3] >= 9).sort((a, b) => b[3] - a[3]);

  // Heights.
  const step = Math.max(cw, ch) > 780 ? 2 : RELIEF_STEP;
  const xs = landRings.flat().map((p) => p[0]), ys = landRings.flat().map((p) => p[1]);
  const rx = Math.max(0, Math.floor(Math.min(...xs) - 9)), ry = Math.max(0, Math.floor(Math.min(...ys) - 9));
  const rw = Math.ceil((Math.min(w, Math.max(...xs) + 9) - rx) / step) + 1, rh = Math.ceil((Math.min(h, Math.max(...ys) + 9) - ry) / step) + 1;
  const groundKm = step * km, zoom = Math.max(3, Math.min(8, Math.ceil(Math.log2((156.543 * Math.cos((lat0 * Math.PI) / 180)) / (groundKm * 0.75)))));
  const metres = new Float32Array(rw * rh), known = new Uint8Array(rw * rh);
  const farField = distanceField(mine, W, H, 1e4), wanted = [];
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const ux = rx + x * step, uy = ry + y * step, i2 = Math.round((uy + pad) * Q - 0.5) * W + Math.round((ux + pad) * Q - 0.5);
    if (farField[i2] > 8 * Q) continue;
    known[y * rw + x] = 1;
    wanted.push([y * rw + x, ux, uy, closed[i2]]);
  }
  const mercator = ([lng, lat]) => { const size = 256 * 2 ** zoom, s = Math.sin((lat * Math.PI) / 180); return [((lng + 180) / 360) * size, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size]; };
  const spots = wanted.map(([i, x, y, isLand]) => ({ i, isLand, m: mercator(project.invert([x, y])) }));
  const need = new Set(spots.map(({ m }) => `${Math.floor(m[0] / 256)}/${Math.floor(m[1] / 256)}`));
  for (const s of [...need]) { const [x, y] = s.split("/").map(Number); need.add(`${x + 1}/${y}`); need.add(`${x}/${y + 1}`); need.add(`${x + 1}/${y + 1}`); }
  const list = [...need]; let next = 0;
  await Promise.all(Array.from({ length: 12 }, async () => { while (next < list.length) { const [x, y] = list[next++].split("/").map(Number); if (y >= 0 && y < 2 ** zoom) await tile(work, zoom, x, y); } }));
  const sample = async (px, py) => {
    const x = px - 0.5, y = py - 0.5, x0 = Math.floor(x), y0 = Math.floor(y); let sum = 0;
    for (const [dx, dy, f] of [[0, 0, (1 - x + x0) * (1 - y + y0)], [1, 0, (x - x0) * (1 - y + y0)], [0, 1, (1 - x + x0) * (y - y0)], [1, 1, (x - x0) * (y - y0)]]) {
      const t = await tile(work, zoom, Math.floor((x0 + dx) / 256), Math.floor((y0 + dy) / 256));
      sum += f * t[(((y0 + dy) % 256) + 256) % 256 * 256 + (((x0 + dx) % 256) + 256) % 256];
    }
    return sum;
  };
  for (const { i, isLand, m } of spots) metres[i] = isLand ? Math.max(0, await sample(m[0], m[1])) : 0;
  const top = Math.max(200, Math.ceil(metres.reduce((a, b) => Math.max(a, b), 0) / 10) * 10), bytes = new Uint8Array(rw * rh);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(Math.sqrt(metres[i] / top) * 255);

  const file = {
    id, w, h, km: Math.round(km * 1e4) / 1e4,
    view,
    land: landRings.map((r) => encodeRing(r.flat())), fence, near: nearRings.map((r) => encodeRing(r.flat())), lines: lines.map((l) => encodeRing(l.flat())),
    names: names.map(([c, x, y]) => [c, x, y]), far: landAround(frame, lakes),
    relief: { x: rx, y: ry, w: rw, h: rh, step, top, data: encodeHeights(bytes, known, rw, rh) }, cities: [], holes: [],
  };
  const course = buildCourse(file);

  // Cities sit on their real spot, or as close to it as leaves room for the cup.
  const placed = [];
  for (const city of cities) {
    const at = project([city.lo, city.la]); if (!at || (spec.towns && !inBox(spec.towns, [city.lo, city.la]))) continue;
    const spot = freeSpot(course, at[0], at[1], 16, CUP_R + 3.5) ?? (spec.must?.includes(city.n) ? freeSpot(course, at[0], at[1], 24, CUP_R + 1.5) : null);
    if (!spot) continue;
    placed.push({ ...city, x: spot[0], y: spot[1] });
  }
  return { file, placed, zoom, known: spec.known };
}

/** Names as people write them, English and German, where the source has districts, old names or rare spellings. */
const SAY = {
  "Donostia-San Sebastián": ["San Sebastián"], "Nur-Sultan": ["Astana"], Karaganda: ["Karaganda"], "İzmir": ["Izmir"], Osaka: ["Osaka"], Kyoto: ["Kyoto"], "New York City": ["New York"], "Yogyakarta City": ["Yogyakarta"],
  Klagenfurt: ["Klagenfurt"], Fribourg: ["Fribourg", "Freiburg"], Kalgoorlie: ["Kalgoorlie"], Medellin: ["Medellín"], "San Juan de Pasto": ["Pasto"], Cuzco: ["Cusco"], "Limón": ["Limón", "Puerto Limón"],
  "Puebla City": ["Puebla"], "León de Los Aldama": ["León"], "Chihuahua City": ["Chihuahua"], "Acapulco de Juárez": ["Acapulco"],
  "Harar Jugol": ["Harar"], Awasa: ["Hawassa"], Mansoura: ["Mansoura", "Al-Mansura"], Ahwaz: ["Ahvaz"], Kermanshah: ["Kermanshah", "Kermanschah"],
  Haiphong: ["Haiphong"], "Da Nang": ["Da Nang"], "Qui Nhơn": ["Quy Nhơn"], Baguio: ["Baguio"], Legazpi: ["Legazpi"], Vigan: ["Vigan"], "Batangas City": ["Batangas"], "Tarlac City": ["Tarlac"],
  "Cluj-Napoca": ["Cluj-Napoca"], "Timișoara": ["Timișoara"], "Galați": ["Galați"], Craiova: ["Craiova"], "Constanța": ["Constanța"], "Bacău": ["Bacău"], Sibiu: ["Sibiu"],
  Katowice: ["Katowice", "Kattowitz"], "České Budějovice": ["České Budějovice", "Budweis"], Bethanie: ["Bethanie"], "Whangārei": ["Whangārei"],
};
function cityNames(city) {
  const [name, german = name] = (SAY[city.n] ?? [city.n, city.d?.replace(/^(Gemeinde|Distrikt|Bezirk|Provinz) /, "")]).map((text) => text?.replace(/'/g, "’"));
  return [name, german === name ? 0 : german];
}

function openSimplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = points[a], [bx, by] = points[b], length = Math.hypot(bx - ax, by - ay) || 1e-9;
    let worst = 0, index = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - points[i][1]) - (ax - points[i][0]) * (by - ay)) / length; if (d > worst) { worst = d; index = i; } }
    if (worst > tolerance) { keep[index] = 1; stack.push([a, index], [index, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

/** The nearest spot with `room` around it, at most `reach` units away. */
function freeSpot(course, x, y, reach, room) {
  let best = null;
  for (let r = 0; r <= reach && !best; r += 1) for (let a = 0; a < Math.max(1, r * 6); a++) {
    const turn = (a / Math.max(1, r * 6)) * Math.PI * 2, px = Math.round((x + Math.cos(turn) * r) * 2) / 2, py = Math.round((y + Math.sin(turn) * r) * 2) / 2;
    if (groundAt(course, px, py) === WATER) continue;
    const free = clearance(course, px, py);
    if (free >= room && (!best || free > best[2])) best = [px, py, free];
  }
  return best;
}

const [, , command, work, only] = process.argv;
if (!["shapes", "holes", "index", "world"].includes(command) || !work) { console.error("Usage: build-golf-courses.mjs shapes|holes|index|world <work> [ids]"); process.exit(1); }
const ids = only ? only.split(",") : Object.keys(COURSES);
mkdirSync(path.join(work, "shapes"), { recursive: true });
mkdirSync(OUT, { recursive: true });

if (command === "shapes") {
  for (const id of ids) {
    const started = Date.now(), built = await buildShape(work, id);
    writeFileSync(path.join(work, "shapes", `${id}.json`), JSON.stringify(built));
    const raw = JSON.stringify(built.file);
    console.log(id, `${built.file.w}×${built.file.h}`, `${built.file.km} km/unit`, `zoom ${built.zoom}`, `${(raw.length / 1024).toFixed(0)} KB`, `gzip ${(gzipSync(raw).length / 1024).toFixed(0)} KB`, `relief ${(gzipSync(built.file.relief.data).length / 1024).toFixed(0)} KB`, `${built.placed.length} cities`, `fence ${built.file.fence.map((f) => f.length / 2).slice(0, 3)}`, `${Date.now() - started} ms`);
    tileCache.clear();
  }
}

// ── Holes ─────────────────────────────────────────────────────────────

/** Six holes per country, short, middling and long in turn. */
const HOLES = 6, LENGTHS = [[120, 200], [200, 320], [85, 150], [290, 480], [150, 250], [230, 400]];
const RUNS = 30;

function randomFrom(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The smallest number of strokes that is enough in six of ten rounds. */
function parOf(results) {
  const sorted = [...results].sort((a, b) => a - b);
  return Math.max(2, sorted[Math.ceil(sorted.length * 0.6) - 1]);
}

function pickHoles(id, { file, placed, known }) {
  const course = buildCourse(file);
  // Known first: the capital, then by size.
  const { first, skip } = COURSES[id], cities = placed.filter((c) => !skip?.includes(c.n)).map((c) => ({ ...c, fame: Math.log10(Math.max(1000, c.p)) + (c.c ? 1.2 : 0) + (first?.includes(c.n) ? 0.6 : 0) })).sort((a, b) => b.fame - a.fame).slice(0, 22);
  const ways = cities.map((c) => wayTo(course, c)), used = new Map(), pairs = new Set(), holes = [];
  const level = (rank) => Math.min(3, Math.max(1, (rank < 3 ? 1 : rank < 8 ? 2 : 3) + (known === 1 ? 0 : known === 2 ? (rank < 3 ? 0 : 1) : 1)));
  const attempt = (to, from, [least, most]) => {
    if (to === from || pairs.has(`${Math.min(to, from)}-${Math.max(to, from)}`) || (used.get(from) ?? 0) >= 2) return false;
    const tee = cities[from], cup = cities[to], way = wayFrom(ways[to], tee.x, tee.y), direct = Math.hypot(tee.x - cup.x, tee.y - cup.y);
    if (!Number.isFinite(way) || way < least || way > most || way > direct * 2.1) return false;
    const proof = solve(course, tee, cup);
    if (!proof.holed) return false;
    const key = `${id}:${tee.n}:${cup.n}`, results = {};
    for (const [mode, unsure] of [["easy", 0], ["medium", 20 + 8 * level(to)], ["hard", 20 + 8 * level(to)]]) {
      const random = randomFrom(`${key}:${mode}`);
      results[mode] = Array.from({ length: RUNS }, () => playLikeAPerson(course, tee, cup, mode, unsure, random));
      if (results[mode].filter((n) => n > MAX_STROKES).length > RUNS * (mode === "easy" ? 0.04 : 0.12)) return false;
    }
    const par = [parOf(results.easy), parOf(results.medium), parOf(results.hard)];
    par[1] = Math.max(par[0], par[1]); par[2] = Math.max(par[1], par[2]);
    if (par[0] > 5 || par[2] > 6) return false;
    let top = 0;
    for (let k = 0; k <= 60; k++) top = Math.max(top, heightAt(course, tee.x + ((cup.x - tee.x) * k) / 60, tee.y + ((cup.y - tee.y) * k) / 60));
    pairs.add(`${Math.min(to, from)}-${Math.max(to, from)}`);
    used.set(from, (used.get(from) ?? 0) + 1);
    holes.push({ to, from, level: level(to), par, km: Math.round(geoDistance([tee.lo, tee.la], [cup.lo, cup.la]) * EARTH_KM), top: Math.round(top / 10) * 10, way, solved: proof.strokes, results });
    return true;
  };
  // Every hole is another city; the tee is one of the best known that fits the length.
  for (let to = 0; to < cities.length && holes.length < HOLES; to++) {
    const wish = LENGTHS[holes.length];
    const tees = cities.map((_, i) => i).sort((a, b) => (used.get(a) ?? 0) * 4 + a - ((used.get(b) ?? 0) * 4 + b));
    if (!tees.some((from) => attempt(to, from, wish))) tees.some((from) => attempt(to, from, [70, 520]));
  }
  // Dots for orientation: every city that is played, then the next largest with some space between them.
  const shown = [...new Set(holes.flatMap((h) => [h.to, h.from]))];
  for (let i = 0; i < cities.length && shown.length < 14; i++) if (!shown.includes(i) && shown.every((k) => Math.hypot(cities[k].x - cities[i].x, cities[k].y - cities[i].y) > 26)) shown.push(i);
  shown.sort((a, b) => a - b);
  file.cities = shown.map((i) => { const c = cities[i]; return [...cityNames(c), c.x, c.y, Math.round(heightAt(course, c.x, c.y)), c.c ? 1 : 0]; });
  file.holes = holes.sort((a, b) => a.level - b.level).map((h, i) => ({ id: `${id}-${i + 1}`, from: shown.indexOf(h.from), to: shown.indexOf(h.to), level: h.level, par: h.par, km: h.km, top: h.top }));
  return holes;
}

if (command === "holes") {
  for (const id of ids) {
    const started = Date.now(), built = JSON.parse(readFileSync(path.join(work, "shapes", `${id}.json`), "utf8")), holes = pickHoles(id, built);
    writeFileSync(path.join(OUT, `${id.toLowerCase()}.json`), JSON.stringify(built.file));
    console.log(id, `${holes.length} holes`, `${Date.now() - started} ms`);
    const spread = (r) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => r.filter((v) => v === n).length).join(" ");
    built.file.holes.forEach((h, i) => console.log(`  ${built.file.cities[h.from][0]} > ${built.file.cities[h.to][0]}, level ${h.level}, par ${h.par.join("/")}, ${h.km} km, way ${Math.round(holes[i].way)}, solved ${holes[i].solved}, easy ${spread(holes[i].results.easy)}, medium ${spread(holes[i].results.medium)}, hard ${spread(holes[i].results.hard)}`));
  }
}

if (command === "world") {
  const lakes = lakesIn(work);
  for (const id of ids) {
    const started = Date.now(), frame = frameOf(id), far = landAround(frame, lakes);
    const renew = (file) => {
      if (file.w !== frame.w || file.h !== frame.h) throw new Error(`${id} was built with another frame, run "shapes" instead`);
      const { relief, cities, holes, ...rest } = file;
      return { ...rest, far, relief, cities, holes };
    };
    const shape = path.join(work, "shapes", `${id}.json`), out = path.join(OUT, `${id.toLowerCase()}.json`), built = JSON.parse(readFileSync(shape, "utf8"));
    writeFileSync(shape, JSON.stringify({ ...built, file: renew(built.file) }));
    const text = JSON.stringify(renew(JSON.parse(readFileSync(out, "utf8"))));
    writeFileSync(out, text);
    console.log(id, `map ${frame.w}×${frame.h}`, `around ${far.box[2] - far.box[0]}×${far.box[3] - far.box[1]}`, `${far.rings.length} rings, ${(JSON.stringify(far).length / 1024).toFixed(1)} KB`, `file ${(text.length / 1024).toFixed(0)} KB`, `${Date.now() - started} ms`);
  }
}

if (command === "index") {
  const index = {}, proofs = {}; let total = 0, largest = 0, count = 0;
  for (const name of readdirSync(OUT).filter((f) => f.endsWith(".json")).sort()) {
    const text = readFileSync(path.join(OUT, name), "utf8"), file = JSON.parse(text);
    if (!COURSES[file.id]) throw new Error(`${name} is not on the list any more`);
    index[file.id] = { known: COURSES[file.id].known, look: COURSES[file.id].look ?? "meadow", holes: file.holes.map((h) => h.level).join("") };
    total += text.length; largest = Math.max(largest, text.length); count += file.holes.length;
    const course = buildCourse(file), spot = (i) => ({ x: file.cities[i][2], y: file.cities[i][3] });
    for (const hole of file.holes) {
      const round = (v, digits) => Math.round(v * 10 ** digits) / 10 ** digits;
      // Rounded strokes end elsewhere than exact ones, so the rounded ones are what is played.
      const { holed, shots } = solve(course, spot(hole.from), spot(hole.to), ({ dx, dy, range }) => { const l = Math.hypot(dx, dy); return { dx: round(dx / l, 4), dy: round(dy / l, 4), range: round(range, 2) }; });
      if (!holed) throw new Error(`${hole.id} cannot be finished`);
      proofs[hole.id] = shots.flatMap(({ dx, dy, range }) => [dx, dy, range]);
    }
  }
  writeFileSync(path.join(ROOT, "src/games/country-golf/holes.json"), `{\n${Object.entries(index).map(([id, v]) => `  ${JSON.stringify(id)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  writeFileSync(path.join(ROOT, "src/games/country-golf/proofs.json"), `{\n${Object.entries(proofs).map(([id, v]) => `  ${JSON.stringify(id)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  console.log(`${Object.keys(index).length} courses, ${count} holes, ${(total / 1024).toFixed(0)} KB in all, largest ${(largest / 1024).toFixed(0)} KB`);
}
