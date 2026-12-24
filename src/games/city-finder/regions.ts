import { feature, mesh } from "topojson-client";
import type { Locale } from "@/lib/types";
import type { LngLat } from "./logic";

/** One state/province from public/geo/regions/<cca3>.json (see scripts/build-city-regions.mjs). */
export interface Region {
  id: string;
  /** English name. */
  n: string;
  /** German name, only when it differs. */
  d?: string;
  polygons: GeoJSON.Position[][][];
  /** [west, south, east, north] with longitudes unwrapped along the rings. */
  box: [number, number, number, number];
  /** Rough planar size, used to prefer the smaller of two overlapping regions. */
  area: number;
  geometry: GeoJSON.MultiPolygon;
}

export interface RegionSet {
  regions: Region[];
  /** Shared inner borders, each drawn once. */
  borders: GeoJSON.MultiLineString;
  /**
   * Region id per listed city (English name), decided at build time by
   * point-in-polygon on the full-detail outlines, so simplification cannot
   * move a city across a border.
   */
  cityRegions?: Record<string, string>;
}

/** Coastal places can sit just outside the simplified outlines; this much slack still counts. */
export const REGION_TOLERANCE_KM = 15;
/** Share of a round's points added when the pin lands in the city's own region. */
export const REGION_BONUS = 0.25;

interface RegionTopology {
  type: "Topology";
  cities?: Record<string, string>;
  objects: { regions: { type: "GeometryCollection"; geometries: { id?: string; properties?: { n?: string; d?: string } }[] } };
}

function unwrap(x: number, around: number): number {
  let value = x;
  while (value - around > 180) value -= 360;
  while (value - around < -180) value += 360;
  return value;
}

function boxOf(polygons: GeoJSON.Position[][][]): [number, number, number, number] {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const polygon of polygons) {
    const ring = polygon[0];
    let previous = NaN;
    for (const [rawLng, lat] of ring) {
      const lng = Number.isFinite(previous) ? unwrap(rawLng, previous) : rawLng;
      previous = lng;
      west = Math.min(west, lng); east = Math.max(east, lng);
      south = Math.min(south, lat); north = Math.max(north, lat);
    }
  }
  return [west, south, east, north];
}

function planarArea(polygons: GeoJSON.Position[][][]): number {
  let total = 0;
  for (const polygon of polygons) {
    const ring = polygon[0];
    let sum = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      sum += unwrap(ring[j][0], ring[0][0]) * ring[i][1] - unwrap(ring[i][0], ring[0][0]) * ring[j][1];
    }
    total += Math.abs(sum / 2);
  }
  return total;
}

function signedArea(ring: GeoJSON.Position[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += unwrap(ring[j][0], ring[0][0]) * ring[i][1] - unwrap(ring[i][0], ring[0][0]) * ring[j][1];
  }
  return sum / 2;
}

/** d3-geo's spherical convention: outer rings clockwise, holes counter-clockwise (planar, y up). */
function rewind(polygon: GeoJSON.Position[][]): GeoJSON.Position[][] {
  return polygon.map((ring, index) => {
    const clockwise = signedArea(ring) < 0;
    return clockwise === (index === 0) ? ring : [...ring].reverse();
  });
}

export function parseRegions(topo: RegionTopology): RegionSet {
  const object = topo.objects.regions;
  const collection = feature(topo as never, object as never) as unknown as GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { n?: string; d?: string }>;
  const regions: Region[] = collection.features.map((f, index) => {
    const polygons = (f.geometry?.type === "Polygon" ? [f.geometry.coordinates] : f.geometry?.type === "MultiPolygon" ? f.geometry.coordinates : [])
      .filter((polygon) => polygon[0]?.length >= 4)
      .map(rewind);
    return {
      id: String(f.id ?? index),
      n: f.properties?.n ?? String(f.id ?? index),
      ...(f.properties?.d ? { d: f.properties.d } : {}),
      polygons,
      box: boxOf(polygons),
      area: planarArea(polygons),
      geometry: { type: "MultiPolygon" as const, coordinates: polygons },
    };
  }).filter((region) => region.polygons.length > 0);
  const borders = mesh(topo as never, object as never, (a: unknown, b: unknown) => a !== b) as unknown as GeoJSON.MultiLineString;
  return { regions, borders, ...(topo.cities ? { cityRegions: topo.cities } : {}) };
}

/** A listed city's region: the stored full-detail match, else point-in-polygon on the outlines. */
export function regionOfCity(city: { n: string; la: number; lo: number }, set: RegionSet | null | undefined): Region | null {
  if (!set) return null;
  const id = set.cityRegions?.[city.n];
  return (id ? set.regions.find((region) => region.id === id) : undefined) ?? regionAt([city.lo, city.la], set);
}

const cache = new Map<string, Promise<RegionSet>>();

/** Lazily fetched per country; failures are not cached so a retry can succeed. */
export function loadRegions(cca3: string): Promise<RegionSet> {
  const key = cca3.toUpperCase();
  let request = cache.get(key);
  if (!request) {
    request = fetch(`/geo/regions/${key}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load regions for ${key} (${response.status})`);
        return response.json() as Promise<RegionTopology>;
      })
      .then(parseRegions);
    request.catch(() => cache.delete(key));
    cache.set(key, request);
  }
  return request;
}

/** Even-odd ray casting on every ring: independent of ring winding, longitudes unwrapped around the point. */
export function pointInPolygon([lng, lat]: LngLat, polygon: GeoJSON.Position[][]): boolean {
  let inside = false;
  for (const ring of polygon) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = unwrap(ring[i][0], lng), yi = ring[i][1];
      const xj = unwrap(ring[j][0], lng), yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

function inBox([lng, lat]: LngLat, box: Region["box"], marginDeg = 0): boolean {
  if (lat < box[1] - marginDeg || lat > box[3] + marginDeg) return false;
  return [-360, 0, 360].some((shift) => lng + shift >= box[0] - marginDeg && lng + shift <= box[2] + marginDeg);
}

/** Approximate km from a point to a region's outline (local equirectangular). */
export function distanceToRegionKm(point: LngLat, region: Region): number {
  const [lng, lat] = point;
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  for (const polygon of region.polygons) {
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const ax = (unwrap(ring[j][0], lng) - lng) * kx, ay = (ring[j][1] - lat) * ky;
        const bx = (unwrap(ring[i][0], lng) - lng) * kx, by = (ring[i][1] - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
  }
  return best;
}

/**
 * The region containing the point. Inside several (shouldn't happen) → the
 * smallest; inside none → the nearest within `toleranceKm` (coasts, shared
 * borders that simplification moved by a few hundred metres).
 */
export function regionAt(point: LngLat, set: RegionSet | null | undefined, toleranceKm = REGION_TOLERANCE_KM): Region | null {
  if (!set || !point.every(Number.isFinite)) return null;
  const hits = set.regions.filter((region) => inBox(point, region.box) && region.polygons.some((polygon) => pointInPolygon(point, polygon)));
  if (hits.length) return hits.reduce((best, region) => (region.area < best.area ? region : best));
  if (toleranceKm <= 0) return null;
  const marginDeg = toleranceKm / (111 * Math.max(0.1, Math.cos((point[1] * Math.PI) / 180)));
  let nearest: Region | null = null;
  let nearestKm = toleranceKm;
  for (const region of set.regions) {
    if (!inBox(point, region.box, marginDeg)) continue;
    const km = distanceToRegionKm(point, region);
    if (km <= nearestKm) { nearest = region; nearestKm = km; }
  }
  return nearest;
}

/** True when a point is clearly not in the country: in none of its parts and further than `km` from its outline. */
export function clearlyOutside(point: LngLat, polygons: readonly GeoJSON.Position[][][], km: number): boolean {
  if (polygons.some((polygon) => pointInPolygon(point, polygon))) return false;
  const [lng, lat] = point;
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.57;
  return !polygons.some((polygon) => polygon[0].some((at) => {
    const dy = (at[1] - lat) * ky;
    return Math.abs(dy) <= km && Math.hypot((unwrap(at[0], lng) - lng) * kx, dy) <= km;
  }));
}

export function regionName(region: Pick<Region, "n" | "d">, locale: Locale): string {
  return locale === "de" ? region.d ?? region.n : region.n;
}

/** Bonus points for the right region: a quarter of what the distance earned. */
export function regionBonus(points: number, sameRegion: boolean): number {
  return sameRegion && points > 0 ? Math.round(points * REGION_BONUS) : 0;
}
