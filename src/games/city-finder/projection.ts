import { geoBounds, geoConicConformal, geoMercator, type GeoProjection } from "d3-geo";
import { largestPolygonGeometry } from "@/lib/geometry";
import type { LngLat } from "./logic";

export interface CountryFrame {
  projection: GeoProjection;
  /** Projected pixel box of the play region (home landmass + every listed place). */
  box: [[number, number], [number, number]];
  /** Centre of the play region in degrees (longitude may exceed ±180 when it straddles the antimeridian). */
  center: LngLat;
  kind: "conic" | "mercator";
}

const MAX_RING_SAMPLES = 2500;

/**
 * Points that outline the play region: the country's largest landmass plus
 * all of its listed places. Far-flung parts that hold no listed place (French
 * Guiana, the Aleutians beyond the frame …) are not part of it, so the home
 * country fills the map. A MultiPoint keeps the fit independent of ring
 * winding and works across the antimeridian.
 */
export function playRegionPoints(geometry: GeoJSON.Geometry | null | undefined, places: readonly LngLat[]): LngLat[] {
  const points: LngLat[] = [...places];
  const main = geometry ? largestPolygonGeometry(geometry) : null;
  const ring = main?.coordinates[0] ?? [];
  const step = Math.max(1, Math.ceil(ring.length / MAX_RING_SAMPLES));
  for (let i = 0; i < ring.length; i += step) points.push([ring[i][0], ring[i][1]]);
  return points.filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
}

/**
 * A projection centred on the country and fitted to its play region:
 * conformal conic away from the equator (keeps Russia or Canada from being
 * stretched), Mercator near it, both rotated so nothing crosses the antimeridian.
 */
export function fitCountryProjection(
  points: readonly LngLat[],
  width: number,
  height: number,
  padding = 0.06,
  reserve: { right?: number; bottom?: number } = {},
): CountryFrame {
  const multi: GeoJSON.MultiPoint = { type: "MultiPoint", coordinates: points.map((point) => [point[0], point[1]]) };
  const [[west, south], [eastRaw, north]] = geoBounds(multi);
  const east = eastRaw < west ? eastRaw + 360 : eastRaw;
  let lng = (west + east) / 2;
  if (lng > 180) lng -= 360;
  const lat = (south + north) / 2;
  const span = Math.max(0, north - south);
  const conic = south * north > 0 && Math.min(Math.abs(south), Math.abs(north)) >= 5;
  const projection = conic
    ? geoConicConformal().parallels([south + span / 6, north - span / 6]).rotate([-lng, 0])
    : geoMercator().rotate([-lng, 0]);
  const padX = Math.max(8, width * padding);
  const padY = Math.max(8, height * padding);
  const right = Math.max(padX, reserve.right ?? 0);
  const bottom = Math.max(padY, reserve.bottom ?? 0);
  projection.fitExtent([[padX, padY], [Math.max(padX + 1, width - right), Math.max(padY + 1, height - bottom)]], multi);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const point of points) {
    const p = projection(point);
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]);
    x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
  }
  projection.clipExtent([[-2, -2], [width + 2, height + 2]]);
  return { projection, box: [[x0, y0], [x1, y1]], center: [lng, lat], kind: conic ? "conic" : "mercator" };
}

/** Rough km across the visible map at zoom 1, for sensible zoom limits. */
export function frameWidthKm(frame: CountryFrame, width: number, height: number): number {
  const a = frame.projection.invert?.([0, height / 2]);
  const b = frame.projection.invert?.([width, height / 2]);
  if (!a || !b) return 1000;
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLng = (b[0] - a[0]) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLng / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Number.isFinite(km) && km > 0 ? km : 1000;
}

export type ControlsSide = "right" | "bottom";

/**
 * Fits the country while keeping the zoom buttons off it: tries the buttons
 * as a column on the right and as a row along the bottom, and keeps whichever
 * leaves the country larger (portrait phones usually pick the bottom row).
 */
export function fitAroundControls(points: readonly LngLat[], width: number, height: number, controls: number): CountryFrame & { controls: ControlsSide } {
  const beside = fitCountryProjection(points, width, height, 0.06, { right: controls });
  const below = fitCountryProjection(points, width, height, 0.06, { bottom: controls });
  return below.projection.scale() > beside.projection.scale() * 1.001
    ? { ...below, controls: "bottom" }
    : { ...beside, controls: "right" };
}
