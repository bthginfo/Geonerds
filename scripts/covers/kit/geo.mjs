import { geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { feature, merge, mesh } from "topojson-client";
import { bounds, group } from "./shape.mjs";

const json = async (url) => (await fetch(url)).json();
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

export const countryList = () => once("list", () => json("/src/data/countries.json"));

/**
 * The world's countries by ISO code. `detail` is the Natural Earth scale
 * (110, 50 or 10), `smooth` drops small wiggles on shared borders and coasts
 * alike (size of a triangle in square degrees), so neighbours still fit.
 */
export const world = (detail = 50, smooth = 0) => once(`world-${detail}-${smooth}`, async () => {
  const [list, topology] = await Promise.all([countryList(), json(`/public/geo/countries-${detail}m.json`)]);
  const byNumber = new Map(list.map((country) => [country.ccn3, country.cca3]));
  if (smooth) simplifyArcs(topology, smooth);
  const objects = new Map(), countries = new Map();
  for (const object of topology.objects.countries.geometries) {
    const code = byNumber.get(String(object.id)) ?? { 304: "GRL", "010": "ATA", 732: "ESH", 630: "PRI" }[object.id] ?? object.properties.name;
    // Tiny outlying territories share the number of their country; the country itself wins.
    if ((objects.get(code)?.arcs.length ?? 0) > object.arcs.length) continue;
    objects.set(code, object);
    countries.set(code, feature(topology, object));
  }
  return {
    countries,
    get: (code) => { const found = countries.get(code); if (!found) throw new Error(`No outline for ${code}`); return found; },
    /** Several countries as one piece. */
    join: (codes) => ({ type: "Feature", properties: {}, geometry: merge(topology, codes.map((code) => objects.get(code)).filter(Boolean)) }),
    /** The line two countries share. */
    border: (a, b) => mesh(topology, { type: "GeometryCollection", geometries: [objects.get(a), objects.get(b)] }, (one, other) => one !== other),
    land: () => ({ type: "Feature", properties: {}, geometry: merge(topology, topology.objects.countries.geometries) }),
  };
});

/** Visvalingam on the shared arcs of a topology. */
function simplifyArcs(topology, limit) {
  const { scale: [kx, ky], translate: [dx, dy] } = topology.transform;
  topology.arcs = topology.arcs.map((arc) => {
    let x = 0, y = 0;
    let line = arc.map(([a, b]) => { x += a; y += b; return [x * kx + dx, y * ky + dy]; });
    const area = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2 * Math.cos((b[1] * Math.PI) / 180);
    const closed = line.length > 3 && line[0][0] === line[line.length - 1][0] && line[0][1] === line[line.length - 1][1];
    for (let changed = true; changed && line.length > (closed ? 6 : 3);) {
      changed = false;
      const sizes = line.map((point, i) => (i && i < line.length - 1 ? area(line[i - 1], point, line[i + 1]) : Infinity));
      const kept = line.filter((_, i) => { const drop = sizes[i] < limit && sizes[i] <= sizes[i - 1] && sizes[i] < sizes[i + 1]; changed ||= drop; return !drop; });
      if (kept.length < (closed ? 5 : 2)) break;
      line = kept;
    }
    return line;
  });
  delete topology.transform;
}

const RES = 100; // projections work in hundredths of a scene unit, so that d3 keeps curves fine

/** Collects the rings a d3 path would draw. */
function recorder() {
  const rings = [];
  let ring = null;
  return { rings, beginPath() {}, moveTo: (x, y) => { ring = [[x, y]]; rings.push(ring); }, lineTo: (x, y) => ring.push([x, y]), arc() {}, closePath() {} };
}

/**
 * A map laid into the scene: `box` is the size the fitted feature may take,
 * `at` its middle. `clip` cuts everything beyond a frame of that size.
 */
export function chart(projection, { fit, box = [12, 8], at = [0, 0], zoom = 1, clip = [40, 30] }) {
  projection.fitExtent([[-box[0] * RES / 2, -box[1] * RES / 2], [box[0] * RES / 2, box[1] * RES / 2]], fit);
  const [tx, ty] = projection.translate();
  projection.scale(projection.scale() * zoom).translate([tx * zoom + at[0] * RES, ty * zoom - at[1] * RES]);
  if (clip) projection.clipExtent([[-clip[0] * RES / 2, -clip[1] * RES / 2], [clip[0] * RES / 2, clip[1] * RES / 2]]);
  const toScene = ([x, y]) => [x / RES, -y / RES];
  const draw = (object) => { const context = recorder(); geoPath(projection, context)(object); return context.rings.map((ring) => ring.map(toScene)); };
  return {
    projection,
    at: (lon, lat) => { const point = projection([lon, lat]); return point && toScene(point); },
    /** Polygons of a feature. Pieces smaller than minArea are left out. */
    shape(object, minArea = 0.0006) {
      const geometry = object.geometry ?? object;
      const parts = geometry.type === "MultiPolygon" ? geometry.coordinates : geometry.type === "GeometryCollection" ? geometry.geometries.flatMap((one) => (one.type === "MultiPolygon" ? one.coordinates : [one.coordinates])) : [geometry.coordinates];
      return parts.flatMap((coordinates) => group(draw({ type: "Polygon", coordinates }), minArea));
    },
    line: (object) => draw(object.geometry ?? object).filter((line) => line.length > 1),
    graticule: () => draw(geoGraticule10()).filter((line) => line.length > 1),
  };
}

export { bounds, geoOrthographic, geoPath };
