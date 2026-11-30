import { geoArea, geoPath, type GeoStream } from "d3-geo";
import type { CountryFrame } from "./projection";

export interface MapFeature {
  id?: string | number | null;
  properties?: { name?: string } | null;
  geometry: GeoJSON.Geometry;
}

interface PlanarBox { west: number; east: number; south: number; north: number }
interface Part { owner: string; polygon: GeoJSON.Position[][]; box: PlanarBox }

const partsCache = new WeakMap<readonly MapFeature[], Part[]>();

/** Lon/lat box of a ring, with longitudes unwrapped along the ring so ±180° crossings stay compact. */
function ringBox(ring: GeoJSON.Position[]): PlanarBox {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  let previous = NaN;
  for (const [rawLng, lat] of ring) {
    let lng = rawLng;
    if (Number.isFinite(previous)) {
      while (lng - previous > 180) lng -= 360;
      while (lng - previous < -180) lng += 360;
    }
    previous = lng;
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  return { west, east, south, north };
}

/** Every polygon of every feature with its own box, so a huge neighbour only costs the parts in view. */
function partsOf(features: readonly MapFeature[]): Part[] {
  const cached = partsCache.get(features);
  if (cached) return cached;
  const parts: Part[] = [];
  features.forEach((feature, index) => {
    if (String(feature.id ?? "") === "010") return; // Antarctica
    const owner = feature.id != null ? String(feature.id) : `#${index}`;
    const geometry = feature.geometry;
    const polygons = geometry?.type === "Polygon" ? [geometry.coordinates] : geometry?.type === "MultiPolygon" ? geometry.coordinates : [];
    for (const polygon of polygons) {
      if (!polygon[0]?.length) continue;
      // A few 10m islets come with reversed winding, i.e. "the whole globe
      // except this islet"; drawn, they would flood the map.
      if (polygon[0].length <= 16 && geoArea({ type: "Polygon", coordinates: polygon }) > 2 * Math.PI) continue;
      parts.push({ owner, polygon, box: ringBox(polygon[0]) });
    }
  });
  partsCache.set(features, parts);
  return parts;
}

/** Lon/lat window seen by the canvas (sampled along its border), unwrapped around the frame centre. */
function viewWindow(frame: CountryFrame, width: number, height: number) {
  const samples: [number, number][] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const fx = (i / steps) * width, fy = (i / steps) * height;
    samples.push([fx, 0], [fx, height], [0, fy], [width, fy]);
  }
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  const centerLng = frame.center[0];
  for (const sample of samples) {
    const ll = frame.projection.invert?.(sample);
    if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) continue;
    let lng = ll[0];
    while (lng - centerLng > 180) lng -= 360;
    while (lng - centerLng < -180) lng += 360;
    west = Math.min(west, lng); east = Math.max(east, lng);
    south = Math.min(south, ll[1]); north = Math.max(north, ll[1]);
  }
  const marginLng = (east - west) * 0.1 + 0.5;
  const marginLat = (north - south) * 0.1 + 0.5;
  return { west: west - marginLng, east: east + marginLng, south: south - marginLat, north: north + marginLat };
}

function overlaps(box: PlanarBox, view: ReturnType<typeof viewWindow>): boolean {
  if (box.north < view.south || box.south > view.north) return false;
  return [-360, 0, 360].some((shift) => box.east + shift >= view.west && box.west + shift <= view.east);
}

/** Drops projected points closer than `epsilon` px to the last kept one; detail beyond what zoom can show. */
function thinned(frame: CountryFrame, epsilon: number) {
  return {
    stream(output: GeoStream): GeoStream {
      let lastX = NaN, lastY = NaN, fresh = true;
      const thin: GeoStream = {
        point(x, y) {
          if (fresh || Math.abs(x - lastX) >= epsilon || Math.abs(y - lastY) >= epsilon) {
            output.point(x, y);
            lastX = x; lastY = y; fresh = false;
          }
        },
        lineStart() { fresh = true; output.lineStart(); },
        lineEnd() { output.lineEnd(); },
        polygonStart() { output.polygonStart(); },
        polygonEnd() { output.polygonEnd(); },
        sphere() { output.sphere?.(); },
      };
      return frame.projection.stream(thin);
    },
  };
}

export interface MapPaths {
  /** The selected country (all its parts that fall in view). */
  country: string;
  /** Every other country in view, faint context. */
  neighbors: string[];
}

export function buildMapPaths(features: readonly MapFeature[], ccn3: string, frame: CountryFrame, width: number, height: number): MapPaths {
  const view = viewWindow(frame, width, height);
  const path = geoPath(thinned(frame, 0.2)).digits(1);
  const grouped = new Map<string, GeoJSON.Position[][][]>();
  for (const part of partsOf(features)) {
    if (!overlaps(part.box, view)) continue;
    const list = grouped.get(part.owner) ?? [];
    list.push(part.polygon);
    grouped.set(part.owner, list);
  }
  let country = "";
  const neighbors: string[] = [];
  for (const [owner, polygons] of grouped) {
    const d = path({ type: "MultiPolygon", coordinates: polygons });
    if (!d) continue;
    if (owner === ccn3) country += d;
    else neighbors.push(d);
  }
  return { country, neighbors };
}
