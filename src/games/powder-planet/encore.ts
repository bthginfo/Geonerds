import { angleBetween, dot, toLatLng, toVec3, type Vec3 } from "@/components/globe/math";
import { COUNTRIES } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import { nextPowder, POWDERS } from "./powders";

/** The last handfuls: one for every hit, thrown at what is still white while the globe turns once. */

export interface Handful {
  at: Vec3;
  powder: number;
  /** 0 to 1: when during the turn this place comes into view. */
  when: number;
  seed: number;
}

/** Large countries, because land shows colour better than water. */
const PLACES: readonly Vec3[] = COUNTRIES.filter((country) => country.area > 150_000 && country.latlng).map((country) => toVec3(country.latlng![0], country.latlng![1]));

/** Two places far out in the Pacific, or half the turn would pass by without colour. */
const OCEAN: readonly Vec3[] = [toVec3(16, -156), toVec3(-19, -138)];

/** Latitude in the middle of the picture during the last turn. */
export const LEVEL = 16;

/** The longitude from which most of the colour can be seen. */
function brightest(clouds: readonly { at: Vec3 }[]): number {
  let best = 0, most = -1;
  for (let lng = -180; lng < 180; lng += 5) {
    const eye = toVec3(LEVEL, lng), seen = clouds.reduce((sum, { at }) => sum + Math.max(0, dot(eye, at)) ** 2, 0);
    if (seen > most) { most = seen; best = lng; }
  }
  return best;
}

/** The turn begins and ends with `facing`, the brightest side, in the middle; the globe turns towards the east. */
export function encore(painted: readonly { at: Vec3; powder: number }[], hits: number, seed: string): { facing: number; handfuls: Handful[] } {
  const random = createSeededRandom(`${seed}:encore`), all = [...painted], order = Array.from({ length: POWDERS }, (_, i) => i);
  const places: { at: Vec3; powder: number; seed: number }[] = [];
  for (let i = 0; i < Math.min(hits, PLACES.length); i++) {
    // The widest gap gets the next cloud.
    let best = PLACES[0], gap = -Infinity;
    if (hits > 5 && i < OCEAN.length) best = OCEAN[i];
    else for (const place of PLACES) {
      const close = all.reduce((most, other) => Math.max(most, dot(place, other.at)), -1), room = -close + random() * 0.03;
      if (room > gap) { gap = room; best = place; }
    }
    const nearby = all.map((other) => ({ powder: other.powder, closeness: Math.exp(-angleBetween(best, other.at) / 0.3) }));
    const powder = nextPowder([], nearby, [...order.slice(i % POWDERS), ...order.slice(0, i % POWDERS)]);
    all.push({ at: best, powder });
    places.push({ at: best, powder, seed: random() });
  }
  const facing = brightest(all);
  // Every cloud bursts a little before its place reaches the middle.
  const handfuls = places.map((place) => ({ ...place, when: ((toLatLng(place.at).lng - facing - 28 + 720) % 360) / 360 }));
  return { facing, handfuls: handfuls.sort((a, b) => a.when - b.when) };
}
