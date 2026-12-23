import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import { getCountryByCcn3 } from "@/data/countries";
import { toVec3, wrapLng, type LatLng } from "@/components/globe/math";

/** One outer ring, as unit vectors for drawing and as coordinates for hit tests. */
export interface Ring { owner: string | null; vectors: Float32Array; lng: Float32Array; lat: Float32Array; west: number; east: number; south: number; north: number }
/** Box of a country's largest ring; `east` may pass 180 so that west < east always holds. */
export interface Box { cca3: string; west: number; east: number; south: number; north: number; lat: number; lng: number }
export interface World { rings: Ring[]; boxes: Map<string, Box> }

export function buildWorld(topology: unknown): World {
  const topo = topology as Topology, collection = feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection;
  const rings: Ring[] = [], size = new Map<string, number>(), boxes = new Map<string, Box>();
  for (const item of collection.features) {
    if (String(item.id) === "010") continue;
    const owner = item.id === undefined ? null : getCountryByCcn3(item.id)?.cca3 ?? null, shape = item.geometry;
    const polygons = shape.type === "Polygon" ? [shape.coordinates] : shape.type === "MultiPolygon" ? shape.coordinates : [];
    for (const [outer] of polygons) {
      const n = outer.length, vectors = new Float32Array(n * 3), lng = new Float32Array(n), lat = new Float32Array(n);
      let previous = outer[0][0], west = Infinity, east = -Infinity, south = Infinity, north = -Infinity, area = 0;
      outer.forEach(([rawLng, y], i) => {
        // Unrolled along the ring: a country on the date line keeps one compact box.
        const x = previous + wrapLng(rawLng - previous);
        previous = x;
        vectors.set(toVec3(y, x), i * 3);
        lng[i] = x; lat[i] = y;
        west = Math.min(west, x); east = Math.max(east, x); south = Math.min(south, y); north = Math.max(north, y);
        if (i) area += (lng[i - 1] * y - x * lat[i - 1]) * Math.cos((y * Math.PI) / 180);
      });
      rings.push({ owner, vectors, lng, lat, west, east, south, north });
      if (owner && Math.abs(area) > (size.get(owner) ?? 0)) {
        size.set(owner, Math.abs(area));
        boxes.set(owner, { cca3: owner, west, east, south, north, lat: (south + north) / 2, lng: (west + east) / 2 });
      }
    }
  }
  return { rings, boxes };
}

/** Longitude moved next to the ring, so that plain comparisons work. */
const near = (lng: number, ring: Ring) => { const middle = (ring.west + ring.east) / 2; return middle + wrapLng(lng - middle); };

function inside(ring: Ring, x: number, y: number): boolean {
  if (x < ring.west || x > ring.east || y < ring.south || y > ring.north) return false;
  let hit = false;
  for (let i = 0, j = ring.lng.length - 1; i < ring.lng.length; j = i++) {
    if (ring.lat[i] > y !== ring.lat[j] > y && x < ((ring.lng[j] - ring.lng[i]) * (y - ring.lat[i])) / (ring.lat[j] - ring.lat[i]) + ring.lng[i]) hit = !hit;
  }
  return hit;
}

/** Country under a point, or null for the sea. */
export function countryAt(world: World, point: LatLng): string | null {
  // Rings inside another country (Lesotho) are smaller: the smallest box wins.
  let best: Ring | null = null;
  for (const ring of world.rings) {
    if (inside(ring, near(point.lng, ring), point.lat) && (!best || (ring.east - ring.west) * (ring.north - ring.south) < (best.east - best.west) * (best.north - best.south))) best = ring;
  }
  return best?.owner ?? null;
}

/** Degrees between a point and the closest border of a country; 0 inside it. */
export function gapTo(world: World, cca3: string, point: LatLng): number {
  const squeeze = Math.cos((point.lat * Math.PI) / 180);
  let gap = Infinity;
  for (const ring of world.rings) {
    if (ring.owner !== cca3) continue;
    const x = near(point.lng, ring), y = point.lat;
    if (inside(ring, x, y)) return 0;
    for (let i = 1; i < ring.lng.length; i++) {
      const ax = (ring.lng[i - 1] - x) * squeeze, ay = ring.lat[i - 1] - y, dx = (ring.lng[i] - ring.lng[i - 1]) * squeeze, dy = ring.lat[i] - ring.lat[i - 1];
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      gap = Math.min(gap, Math.hypot(ax + dx * t, ay + dy * t));
    }
  }
  return gap;
}
