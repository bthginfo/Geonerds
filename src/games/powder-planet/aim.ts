import { clamp, dot, normalize, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { around, breadthOf, middleOf, type Atlas } from "./atlas";

/** Decides what a throw has hit, from distances on the screen: a finger is as wide on a small globe as on a large one. */

/** Nothing further than this many pixels from the finger can be hit. */
export const FINGER = 22;
/** Large land counts only when it is touched, give or take this much. */
const TOUCH = 5;
/** Land that takes up less than this many pixels is caught by a finger beside it. */
const SMALL = 14;

export interface NearLand {
  key: string;
  /** Pixels from the finger, 0 on the land itself. */
  px: number;
  /** How wide the country is on the screen. */
  size: number;
}

/** Everything around the finger. */
export interface Tap {
  near: readonly NearLand[];
  /** The country under the finger, null at sea. */
  inside: string | null;
  /** Pixels from the finger to the middle of that country. */
  middle: number;
}

/** The camera, as far as distances on the screen depend on it. */
export interface Eye {
  /** In globe radii. */
  at: Vec3;
  project: (place: Vec3) => { x: number; y: number };
  /** Pixels one degree of ground takes when it is looked at straight. */
  scale: (place: Vec3) => number;
}

/** What lies around a point of the globe, as distances on the screen. */
export function feel(atlas: Atlas, point: LatLng, eye: Eye, middle: (key: string) => LatLng | null = (key) => middleOf(atlas, atlas.owners.get(key)!)): Tap {
  const at = toVec3(point.lat, point.lng), here = eye.project(at), scale = eye.scale(at);
  // Towards the edge of the ball a pixel covers more ground.
  const tilt = Math.max(0.2, dot(at, normalize([eye.at[0] - at[0], eye.at[1] - at[1], eye.at[2] - at[2]])));
  const far = (place: Vec3) => { const p = eye.project(place); return Math.hypot(p.x - here.x, p.y - here.y); };
  const near = around(atlas, point, Math.min(1, ((FINGER / scale) * (Math.PI / 180)) / tilt)).map(({ owner, angle, at: place }) => ({ key: atlas.keys[owner], px: angle ? far(place) : 0, size: breadthOf(atlas, owner) * 2 * scale }));
  const inside = near[0]?.px === 0 ? near[0].key : null, home = inside ? middle(inside) : null;
  return { near, inside, middle: home ? far(toVec3(home.lat, home.lng)) : 0 };
}

/** What a stranger would say was hit. */
export function struck({ near, inside }: Tap): string | null {
  if (inside) return inside;
  let best: NearLand | null = null;
  for (const land of near) if (land.px <= (land.size < SMALL ? FINGER : TOUCH) && (!best || land.px < best.px)) best = land;
  return best?.key ?? null;
}

/** The country that was called gets the benefit of the doubt, a small one more of it than a large one. */
export function countsAs({ near, inside, middle }: Tap, key: string): boolean {
  const own = near.find((land) => land.key === key);
  if (!own || own.px > FINGER) return false;
  if (inside === key) return true;
  const slack = clamp(14 - own.size * 0.4, 4, 12);
  // On another country's land: only close by, and not where that country is clearly meant.
  if (inside) return own.px <= slack && (own.px <= 6 || own.px < middle);
  return own.px <= slack + Math.min(...near.filter((land) => land.key !== key).map((land) => land.px));
}

export interface Aim { slot: number; good: boolean; hit: string | null }

/**
 * Which bowl a throw empties. The bowl in hand goes first; land that another open bowl
 * asks for takes that one, so a player can simply hit whatever is in view.
 */
export function judge(tap: Tap, bowls: readonly (string | null)[], active: number): Aim | null {
  const called = bowls[active], hit = struck(tap);
  if (called && countsAs(tap, called)) return { slot: active, good: true, hit: called };
  const other = hit ? bowls.indexOf(hit) : -1;
  if (other >= 0) return { slot: other, good: true, hit };
  return called ? { slot: active, good: false, hit } : null;
}
