import { clamp, cross, dot, normalize, toLatLng, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";

/** Something that stands on the globe and keeps its size in pixels, whatever the distance. */
export interface Standing { at: Vec3; /** Pixels above and below its foot, and half its width. */ up: number; down: number; half: number }
export interface Picture { width: number; height: number; /** Pixels per unit at distance one. */ focal: number }

/** Where things appear in pixels from the middle of the picture, y pointing up. The camera looks at the centre of the globe. */
export function seenFrom(view: LatLng, distance: number, focal: number, point: Vec3): { x: number; y: number } {
  const out = toVec3(view.lat, view.lng), right = normalize(cross([0, 1, 0], out)), up = cross(out, right), depth = distance - dot(point, out);
  return { x: (dot(point, right) / depth) * focal, y: (dot(point, up) / depth) * focal };
}

/**
 * As close as possible with everything inside the picture. Turning and zooming change each
 * other a little, so both are corrected a few times.
 */
export function frameGroup(things: Standing[], { width, height, focal }: Picture, nearest: number, furthest: number): { view: LatLng; distance: number } {
  let view = toLatLng(normalize(things.reduce<Vec3>((sum, { at }) => [sum[0] + at[0], sum[1] + at[1], sum[2] + at[2]], [0, 0, 0]))), distance = furthest;
  for (let i = 0; i < 8; i++) {
    const spots = things.map((thing) => ({ ...thing, ...seenFrom(view, distance, focal, thing.at) }));
    const left = Math.min(...spots.map((s) => s.x - s.half)), right = Math.max(...spots.map((s) => s.x + s.half)), low = Math.min(...spots.map((s) => s.y - s.down)), high = Math.max(...spots.map((s) => s.y + s.up));
    const across = Math.max(...spots.map((s) => s.x)) - Math.min(...spots.map((s) => s.x)), along = Math.max(...spots.map((s) => s.y)) - Math.min(...spots.map((s) => s.y));
    // Only the way between the feet grows with the zoom.
    const zoom = Math.min((width - (right - left - across)) / Math.max(across, 1), (height - (high - low - along)) / Math.max(along, 1));
    const scale = focal / (distance - 1), turn = [(left + right) / 2 / scale, (low + high) / 2 / scale];
    const out = toVec3(view.lat, view.lng), east = normalize(cross([0, 1, 0], out)), north = cross(out, east);
    view = toLatLng(normalize([0, 1, 2].map((k) => out[k] + east[k] * turn[0] + north[k] * turn[1]) as Vec3));
    distance = clamp(1 + (distance - 1) / Math.max(zoom, 0.05), nearest, furthest);
  }
  return { view, distance };
}
