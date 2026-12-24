import type { Difficulty } from "@/lib/types";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { City, LngLat } from "./logic";

/** A city's built-up urban area from public/geo/city-shapes/<cca3>.json (see scripts/build-city-shapes.mjs). */
export interface CityShape {
  /** Area in km² (all kept parts). */
  a: number;
  /** Outer rings in [lng, lat], largest first. */
  r: LngLat[][];
}

export type Px = [number, number];

interface ShapeManifest { countries: Record<string, { cities: string[] }> }

let manifestRequest: Promise<Record<string, string[]>> | null = null;

/** Which cities have a drawable shape, per country (small; loaded once). */
export function loadShapeIndex(): Promise<Record<string, string[]>> {
  if (!manifestRequest) {
    manifestRequest = fetch("/geo/city-shapes/manifest.json")
      .then((response) => {
        if (!response.ok) throw new Error(`City shapes unavailable (${response.status})`);
        return response.json() as Promise<ShapeManifest>;
      })
      .then((manifest) => Object.fromEntries(Object.entries(manifest.countries).map(([code, entry]) => [code, entry.cities])));
    manifestRequest.catch(() => { manifestRequest = null; });
  }
  return manifestRequest;
}

const shapeCache = new Map<string, Promise<Record<string, CityShape>>>();

export function loadCityShapes(cca3: string): Promise<Record<string, CityShape>> {
  let request = shapeCache.get(cca3);
  if (!request) {
    request = fetch(`/geo/city-shapes/${cca3}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`City shapes for ${cca3} unavailable (${response.status})`);
        return response.json() as Promise<{ cities: Record<string, CityShape> }>;
      })
      .then((file) => file.cities);
    request.catch(() => shapeCache.delete(cca3));
    shapeCache.set(cca3, request);
  }
  return request;
}

/** Only the cities that have a shape, in their original (importance) order. */
export function drawableCities(countries: Record<string, City[]>, index: Record<string, string[]>): Record<string, City[]> {
  const result: Record<string, City[]> = {};
  for (const [code, cities] of Object.entries(countries)) {
    const names = new Set(index[code] ?? []);
    const kept = cities.filter((city) => names.has(city.n));
    if (kept.length) result[code] = kept;
  }
  return result;
}

/**
 * Side of the square drawing frame. It comes from a fixed ladder, so the frame
 * says little about the city's size: the smallest step at least 1.7× the
 * shape's extent.
 */
export const FRAME_LADDER_KM = [24, 40, 64, 100, 160, 240];
export function drawFrameKm(shape: CityShape, centre: LngLat): number {
  const cos = Math.cos((centre[1] * Math.PI) / 180);
  let extent = 0;
  for (const ring of shape.r) for (const [lng, lat] of ring) {
    extent = Math.max(extent, Math.abs((lng - centre[0]) * 111.32 * cos) * 2, Math.abs((lat - centre[1]) * 110.57) * 2);
  }
  return FRAME_LADDER_KM.find((km) => km >= extent * 1.15 && km >= Math.sqrt(shape.a) * 1.7) ?? FRAME_LADDER_KM[FRAME_LADDER_KM.length - 1];
}

function inRing([x, y]: Px, ring: readonly Px[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Intersection over union of the true shape (several rings, any of which
 * counts) and the drawn ring, sampled on a grid over both bounding boxes.
 * Positional: unlike Draw the Outline, the drawing must sit where the city is.
 */
export function shapeIoU(target: readonly Px[][], drawn: readonly Px[], grid = 160): number {
  if (drawn.length < 3 || !target.length) return 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of [...target.flat(), ...drawn]) {
    x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
  }
  const step = Math.max((x1 - x0) / grid, (y1 - y0) / grid, 1e-9);
  let inter = 0, union = 0;
  for (let y = y0 + step / 2; y < y1; y += step) {
    for (let x = x0 + step / 2; x < x1; x += step) {
      const a = target.some((ring) => inRing([x, y], ring));
      const b = inRing([x, y], drawn);
      if (a || b) union += 1;
      if (a && b) inter += 1;
    }
  }
  return union ? inter / union : 0;
}

/** Shape points: nothing below 10 % overlap, full marks from 70 %. */
export const SHAPE_ZERO = 0.1;
export const SHAPE_FULL = 0.7;
export function shapeShare(iou: number): number {
  if (!Number.isFinite(iou)) return 0;
  return Math.min(1, Math.max(0, (iou - SHAPE_ZERO) / (SHAPE_FULL - SHAPE_ZERO)));
}
export function shapePoints(iou: number, difficulty: Difficulty, practice = false): number {
  return practice ? 0 : Math.round(100 * shapeShare(iou) * DIFFICULTY_MULTIPLIER[difficulty]);
}

/** Radii of the distance rings around the centre: two or three that fit the frame. */
export function ringsKm(frameKm: number): number[] {
  const half = frameKm / 2, step = [5, 10, 20, 25, 50].find((km) => half / km <= 3.3) ?? 50;
  return Array.from({ length: Math.floor(half / step + 0.001) }, (_, i) => (i + 1) * step);
}

/** Three corners set with the keyboard already make a shape; a point halfway along each side makes them count as one. */
export function withMidpoints(points: readonly Px[]): Px[] {
  if (points.length < 3 || points.length >= 6) return [...points];
  return points.flatMap((point, i): Px[] => {
    const next = points[(i + 1) % points.length];
    return [point, [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2]];
  });
}

/** A drawing counts once it encloses something: enough points and not a sliver. */
export function drawingValid(points: readonly Px[], minSide = 16): boolean {
  if (points.length < 6) return false;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return Math.max(...xs) - Math.min(...xs) >= minSide && Math.max(...ys) - Math.min(...ys) >= minSide;
}
