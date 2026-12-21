/**
 * Label/marker anchor per country for World Empire: the most inland point of the
 * largest landmass at 1:50m, as [longitude, latitude]. Run: node scripts/build-world-empire-anchors.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";

const root = new URL("../", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const countries = read("src/data/countries.json");
const topo = read("public/geo/countries-50m.json");
const features = feature(topo, topo.objects.countries).features;

/** Longitudes made continuous across the date line. */
function unwrap(ring) {
  let previous = ring[0][0];
  return ring.map(([lng, lat]) => {
    while (lng - previous > 180) lng -= 360;
    while (lng - previous < -180) lng += 360;
    previous = lng;
    return [lng, lat];
  });
}
function area(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(sum / 2) * Math.cos((ring[0][1] * Math.PI) / 180);
}
function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function edgeDistance([x, y], ring, sx) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = (ring[j][0] - x) * sx, ay = ring[j][1] - y, bx = (ring[i][0] - x) * sx, by = ring[i][1] - y;
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
function inlandPoint(ring) {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = Math.max(0.2, Math.cos((((y0 + y1) / 2) * Math.PI) / 180));
  let best = { point: [(x0 + x1) / 2, (y0 + y1) / 2], distance: -1 };
  for (let pass = 0; pass < 4; pass++) {
    const steps = 24;
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps; j++) {
      const point = [x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * j) / steps];
      if (!inside(point, ring)) continue;
      const distance = edgeDistance(point, ring, sx);
      if (distance > best.distance) best = { point, distance };
    }
    const w = (x1 - x0) / 10, h = (y1 - y0) / 10;
    [x0, x1, y0, y1] = [best.point[0] - w, best.point[0] + w, best.point[1] - h, best.point[1] + h];
  }
  return best.point;
}

const out = {};
for (const country of countries) {
  let best = null;
  for (const f of features) {
    if (String(f.id) !== country.ccn3) continue;
    for (const polygon of f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) {
      const ring = unwrap(polygon[0]);
      const size = area(ring);
      if (!best || size > best.size) best = { ring, size };
    }
  }
  const [lng, lat] = best ? inlandPoint(best.ring) : [country.latlng[1], country.latlng[0]];
  if (!best) console.log("no geometry, using catalogue point:", country.cca3);
  out[country.cca3] = [Number((((lng + 540) % 360) - 180).toFixed(2)), Number(lat.toFixed(2))];
}
writeFileSync(new URL("src/data/world-empire-anchors.json", root), `${JSON.stringify(out)}\n`);
console.log(Object.keys(out).length, "anchors");
