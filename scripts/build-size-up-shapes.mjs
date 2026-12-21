// Builds src/data/size-up-shapes.json for "Bigger Than You Think":
// compact home-landmass outlines whose true (spherical) area agrees with the
// area in src/data/countries.json. Run: node scripts/build-size-up-shapes.mjs
import fs from "node:fs";
import { feature } from "topojson-client";
import { geoArea, geoAzimuthalEqualArea, geoCentroid } from "d3-geo";

const EARTH_KM2 = 6371.0072 ** 2;
const MIN_AREA_KM2 = 20_000;
/** Outline and dataset must agree this closely, otherwise the country is left out. */
const TOLERANCE = 0.05;
const MAX_POINTS = 190;
const SCALE = 50; // 0.02 degree grid

/**
 * Countries whose area depends on a territorial dispute (either in the
 * published figure or in the drawn border). They never appear in this game.
 */
const DISPUTED = new Set(["RUS", "UKR", "CHN", "IND", "PAK", "TWN", "PSE", "ISR", "SYR", "LBN", "MAR", "ESH", "SRB", "UNK", "CYP", "GEO", "ARM", "AZE", "MDA", "SOM", "SDN", "SSD", "EGY", "AFG", "VEN", "GUY", "KGZ", "TJK", "ERI", "ETH"]);
/** Far parts that belong to the home country's own land area. */
const KEEP_FAR = { USA: (lon, lat) => lat > 50 };

const topo = JSON.parse(fs.readFileSync("public/geo/countries-50m.json", "utf8"));
const countries = JSON.parse(fs.readFileSync("src/data/countries.json", "utf8"));
const features = new Map();
for (const f of feature(topo, topo.objects.countries).features) {
  if (!f.id) continue;
  const old = features.get(String(f.id));
  if (!old || geoArea(f) > geoArea(old)) features.set(String(f.id), f);
}

const km2 = (coordinates) => geoArea({ type: "Polygon", coordinates }) * EARTH_KM2;

/** Visvalingam–Whyatt on projected points; returns the kept original points. */
function simplify(ring, project, keep) {
  const pts = ring.slice(0, -1).map((p) => ({ p, q: project(p) }));
  const area = (a, b, c) => Math.abs((b.q[0] - a.q[0]) * (c.q[1] - a.q[1]) - (c.q[0] - a.q[0]) * (b.q[1] - a.q[1])) / 2;
  while (pts.length > Math.max(4, keep)) {
    let best = 0, bestArea = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const value = area(pts[(i + pts.length - 1) % pts.length], pts[i], pts[(i + 1) % pts.length]);
      if (value < bestArea) { bestArea = value; best = i; }
    }
    pts.splice(best, 1);
  }
  return pts.map(({ p }) => p);
}

const encode = (points) => {
  const out = [];
  let x = 0, y = 0;
  for (const [lon, lat] of points) {
    const a = Math.round(lon * SCALE), b = Math.round(lat * SCALE);
    out.push(a - x, b - y);
    x = a; y = b;
  }
  return out;
};

const shapes = {};
const skipped = [];
for (const c of countries) {
  if (!c.independent || !c.unMember || c.area < MIN_AREA_KM2 || DISPUTED.has(c.cca3)) continue;
  const f = features.get(c.ccn3);
  if (!f) { skipped.push(`${c.cca3}:none`); continue; }
  const polygons = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)
    .map((coordinates) => ({ coordinates, area: km2(coordinates), centre: geoCentroid({ type: "Polygon", coordinates }) }))
    .filter((p) => p.area < 2 * Math.PI * EARTH_KM2)
    .sort((a, b) => b.area - a.area);
  const main = polygons[0];
  const kept = polygons.filter((p) => {
    if (p === main) return true;
    if (p.area < main.area * 0.004) return false;
    if (KEEP_FAR[c.cca3]?.(...p.centre)) return true;
    const dLon = Math.abs(p.centre[0] - main.centre[0]);
    return Math.hypot(Math.min(dLon, 360 - dLon) * Math.cos((main.centre[1] * Math.PI) / 180), p.centre[1] - main.centre[1]) <= (c.cca3 === "NOR" ? 9 : 24);
  }).slice(0, 14);
  const total = kept.reduce((sum, p) => sum + p.area, 0);
  if (Math.abs(total / c.area - 1) > TOLERANCE) { skipped.push(`${c.cca3}:${(total / c.area).toFixed(3)}`); continue; }
  const centre = geoCentroid({ type: "MultiPolygon", coordinates: kept.map((p) => p.coordinates) });
  const projection = geoAzimuthalEqualArea().rotate([-centre[0], -centre[1]]).scale(1000).translate([0, 0]);
  const rings = kept.flatMap((p) => p.coordinates.filter((ring, i) => i === 0 || km2([[...ring].reverse()]) > main.area * 0.01));
  const weight = rings.map((ring) => Math.sqrt(Math.min(km2([ring]), km2([[...ring].reverse()]))));
  const sum = weight.reduce((a, b) => a + b, 0);
  const wanted = Math.min(MAX_POINTS, 70 + Math.sqrt(c.area) / 14);
  shapes[c.cca3] = {
    c: centre.map((v) => Math.round(v * 100) / 100),
    r: rings.map((ring, i) => encode(simplify(ring, projection, Math.round((wanted * weight[i]) / sum)))),
  };
}
fs.writeFileSync("src/data/size-up-shapes.json", `${JSON.stringify({ scale: SCALE, shapes })}\n`);
console.log(Object.keys(shapes).length, "countries,", fs.statSync("src/data/size-up-shapes.json").size, "bytes");
console.log(Object.keys(shapes).join(" "));
console.log("skipped for area mismatch:", skipped.join(" "));
