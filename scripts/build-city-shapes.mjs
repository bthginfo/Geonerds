#!/usr/bin/env node
/**
 * Builds public/geo/city-shapes/<cca3>.json for City Finder's "Draw the city"
 * mode from Natural Earth 1:10m Urban Areas (LandScan-derived, with names;
 * public domain, https://www.naturalearthdata.com/), plus a manifest.
 *
 * Usage: node scripts/build-city-shapes.mjs <ne_10m_urban_areas_landscan.geojson>
 * Download: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_urban_areas_landscan.geojson
 *
 * These are built-up urban areas derived from satellite and population data,
 * not administrative city limits. A city of src/data/country-cities.json gets
 * a shape when an urban polygon contains its point (or lies within MATCH_KM)
 * AND carries the same name, so a suburb never inherits its neighbour's
 * agglomeration. Only substantial shapes (≥ MIN_AREA_KM2, enough vertices)
 * are kept. Parts under 5 % of the largest one and holes are dropped; the
 * rings are simplified (Douglas–Peucker, tolerance ≥ 1/100 of the shape's
 * extent, coarser until ≤ 120 vertices remain) and rounded to 4 decimals (≈ 10 m).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/build-city-shapes.mjs <ne_10m_urban_areas_landscan.geojson>");
  process.exit(1);
}
const raw = readFileSync(source);
const cityData = JSON.parse(readFileSync(new URL("../src/data/country-cities.json", import.meta.url), "utf8"));
const outDir = new URL("../public/geo/city-shapes/", import.meta.url);

export const MIN_AREA_KM2 = 30;
const MATCH_KM = 5;
const NEAR_PART_KM = 40;
const MIN_VERTICES = 8;
const MAX_VERTICES = 120;
const KM_PER_DEG = 111.32;

const normalize = (value) => String(value ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").replace(/\b(city|de|del|la|el|al|the)\b/g, " ").replace(/\s+/g, "").trim();

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

/** Same place name, allowing transliteration variants and "Frankfurt am Main" vs "Frankfurt". */
function sameName(urban, names) {
  const u = normalize(urban);
  if (!u) return false;
  return names.map(normalize).filter(Boolean).some((n) =>
    n === u || (Math.min(n.length, u.length) >= 5 && (n.startsWith(u) || u.startsWith(n))) || editDistance(n, u) <= Math.max(1, Math.floor(Math.max(n.length, u.length) * 0.2)));
}

function polygonsOf(geometry) {
  if (geometry?.type === "Polygon") return [geometry.coordinates];
  if (geometry?.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

/** Local km coordinates around a reference latitude. */
function toKm([lng, lat], lat0) {
  return [lng * KM_PER_DEG * Math.cos((lat0 * Math.PI) / 180), lat * 110.57];
}
function ringAreaKm2(ring, lat0) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = toKm(ring[i], lat0), [xj, yj] = toKm(ring[j], lat0);
    sum += xj * yi - xi * yj;
  }
  return Math.abs(sum / 2);
}
function inRing([lng, lat], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distanceKm(point, ring, lat0) {
  const [px, py] = toKm(point, lat0);
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = toKm(ring[j], lat0), [bx, by] = toKm(ring[i], lat0);
    const dx = bx - ax, dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx - px, ay + t * dy - py));
  }
  return best;
}

function douglasPeucker(points, tolerance) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const [ax, ay] = points[first], [bx, by] = points[last];
    const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy) || 1e-12;
    let index = -1, max = tolerance;
    for (let i = first + 1; i < last; i++) {
      const d = Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / length;
      if (d > max) { max = d; index = i; }
    }
    if (index >= 0) { keep[index] = 1; stack.push([first, index], [index, last]); }
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplify a closed ring in km space and return it in degrees (rounded). */
function simplifyRing(ring, lat0, tolerance) {
  const cos = Math.cos((lat0 * Math.PI) / 180);
  const km = ring.slice(0, -1).map((p) => toKm(p, lat0));
  // Split at the vertex farthest from the first one so both halves are open polylines.
  let far = 0, farD = -1;
  km.forEach(([x, y], i) => { const d = Math.hypot(x - km[0][0], y - km[0][1]); if (d > farD) { farD = d; far = i; } });
  const a = douglasPeucker(km.slice(0, far + 1), tolerance);
  const b = douglasPeucker([...km.slice(far), km[0]], tolerance);
  const out = [...a, ...b.slice(1, -1)].map(([x, y]) => [
    Math.round((x / (KM_PER_DEG * cos)) * 1e4) / 1e4,
    Math.round((y / 110.57) * 1e4) / 1e4,
  ]);
  return [...out, out[0]];
}

// ---- Urban areas ------------------------------------------------------------
const urban = [];
for (const f of JSON.parse(raw.toString("utf8")).features) {
  const name = f.properties?.name_conve;
  const polygons = polygonsOf(f.geometry).filter((polygon) => polygon[0]?.length >= 4);
  if (!polygons.length) continue;
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const polygon of polygons) for (const [lng, lat] of polygon[0]) {
    west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat);
  }
  if (east - west > 180) continue; // none in practice; avoid antimeridian special cases
  urban.push({ name, polygons, west, south, east, north });
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const manifest = {
  source: "Natural Earth 1:10m Urban Areas (LandScan-derived, with names) v5 (public domain)",
  sourceSha256: createHash("sha256").update(raw).digest("hex"),
  note: "Built-up urban areas from satellite-derived data, not administrative city boundaries.",
  minAreaKm2: MIN_AREA_KM2,
  countries: {},
};
let totalBytes = 0, matched = 0, considered = 0;
const reasons = { noPolygon: 0, nameMismatch: 0, tooSmall: 0 };

for (const [cca3, cities] of Object.entries(cityData.countries).sort(([a], [b]) => a.localeCompare(b))) {
  const shapes = {};
  for (const city of cities) {
    considered += 1;
    const point = [city.lo, city.la];
    const margin = MATCH_KM / KM_PER_DEG / Math.max(0.2, Math.cos((city.la * Math.PI) / 180));
    const near = urban.filter((u) => city.lo >= u.west - margin && city.lo <= u.east + margin && city.la >= u.south - margin && city.la <= u.north + margin);
    let best = null, bestKm = Infinity;
    for (const u of near) {
      for (const polygon of u.polygons) {
        const km = inRing(point, polygon[0]) ? 0 : distanceKm(point, polygon[0], city.la);
        if (km < bestKm) { best = u; bestKm = km; }
      }
    }
    if (!best || bestKm > MATCH_KM) { reasons.noPolygon += 1; continue; }
    if (!sameName(best.name, [city.n, city.d])) { reasons.nameMismatch += 1; continue; }
    // Some features bundle same-named places far apart (Cádiz, Spain + Cadiz, Philippines): keep the parts near the city.
    const parts = best.polygons
      .filter((polygon) => inRing(point, polygon[0]) || distanceKm(point, polygon[0], city.la) <= NEAR_PART_KM)
      .map((polygon) => ({ ring: polygon[0], area: ringAreaKm2(polygon[0], city.la) }))
      .sort((a, b) => b.area - a.area);
    if (!parts.length) { reasons.noPolygon += 1; continue; }
    const total = parts.reduce((sum, part) => sum + part.area, 0);
    if (total < MIN_AREA_KM2 || parts[0].ring.length < MIN_VERTICES) { reasons.tooSmall += 1; continue; }
    const keptParts = parts.filter((part) => part.area >= parts[0].area * 0.05);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const { ring } of keptParts) for (const p of ring) {
      const [x, y] = toKm(p, city.la);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const extent = Math.max(x1 - x0, y1 - y0);
    // Detail a player can draw: coarser until the outline has at most MAX_VERTICES points.
    let tolerance = extent / 100;
    let rings = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      rings = keptParts.map(({ ring }) => simplifyRing(ring, city.la, tolerance)).filter((ring) => ring.length >= 4);
      if (rings.reduce((sum, ring) => sum + ring.length, 0) <= MAX_VERTICES) break;
      tolerance *= 1.4;
    }
    if (!rings.length || rings[0].length < MIN_VERTICES) { reasons.tooSmall += 1; continue; }
    shapes[city.n] = { a: Math.round(keptParts.reduce((sum, part) => sum + part.area, 0)), r: rings };
    matched += 1;
  }
  const names = Object.keys(shapes);
  if (!names.length) continue;
  const text = JSON.stringify({ cities: shapes });
  writeFileSync(new URL(`${cca3}.json`, outDir), text);
  totalBytes += Buffer.byteLength(text);
  manifest.countries[cca3] = { cities: names, bytes: Buffer.byteLength(text) };
}

writeFileSync(new URL("manifest.json", outDir), JSON.stringify(manifest) + "\n");
const counts = Object.values(manifest.countries).map((c) => c.cities.length);
console.log(`cities with a shape: ${matched} of ${considered}; countries: ${counts.length} (≥5: ${counts.filter((n) => n >= 5).length}, ≥8: ${counts.filter((n) => n >= 8).length}, ≥10: ${counts.filter((n) => n >= 10).length})`);
console.log(`skipped: ${JSON.stringify(reasons)}; total ${(totalBytes / 1024).toFixed(0)} KB, largest ${(Math.max(...Object.values(manifest.countries).map((c) => c.bytes)) / 1024).toFixed(1)} KB`);
