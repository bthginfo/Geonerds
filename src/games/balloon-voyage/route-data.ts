import { DATA_VERSION, ROUTE_INDEX, type RouteEntry } from "./route-index";

/** A route as scripts/build-balloon-routes.mjs writes it. Times are seconds at normal wind, heights metres. */
export interface Named { en: string; de?: string }
export type PlaceKind = "p" | "c" | "s" | "n" | "w" | "d";
export interface RoutePlace extends Named { t: number; kind: PlaceKind; art?: string }
export interface RouteLeg {
  /** cca3 of the country. */
  c: string;
  /** When its border is crossed; 0 for the first country. */
  t: number;
  km: number;
  /** Other countries near this border: [cca3, distance in km, bearing off the course in degrees]. */
  d?: [string, number, number][];
}
export interface RouteFile {
  id: string; from: Named; to: Named; km: number; total: number;
  legs: RouteLeg[]; places: RoutePlace[];
  /** [time, size 0 to 3] of towns below. */
  towns: [number, number][];
  /** Two points per second, [lng, lat]. */
  path: [number, number][];
  glow: string; biomes: string; main: string; ridges: string[]; kms: string;
}

export interface Route extends Omit<RouteFile, "main" | "ridges" | "kms" | "glow"> {
  metres: Int16Array;
  /** What the balloon can touch: land or the surface of the water, in height units (0 sea level, 100 top of the picture). */
  ground: Float32Array;
  /** Sea bed below the water, 0 on land. */
  bed: Float32Array;
  ridges: Float32Array[];
  kms: Uint16Array;
  glow: Uint8Array;
}

/** Landscape before the start and after the end, in seconds. */
export const PRE = 5, POST = 9;
export const RATE = 12;
export const RIDGE_RATES = [8, 6, 4] as const;

/** Metres to height units. Low hills stay visible and the Himalaya still leaves room to fly. */
export const lift = (metres: number) => (metres <= 0 ? 0 : 54 * (metres / 8000) ** 0.72);

const bytes = (text: string) => { const raw = atob(text), out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out; };
const shorts = (text: string) => { const b = bytes(text); return new Int16Array(b.buffer, 0, b.length >> 1); };

function blur(values: Float32Array, radius: number) {
  const out = new Float32Array(values.length);
  let sum = 0, count = 0;
  for (let i = -radius; i < values.length; i++) {
    if (i + radius < values.length) { sum += values[i + radius]; count++; }
    if (i - radius - 1 >= 0) { sum -= values[i - radius - 1]; count--; }
    if (i >= 0) out[i] = sum / count;
  }
  return out;
}

/**
 * The real profile with its local relief brought out, and foothills wherever a wall would rise
 * faster than a balloon. Steep coasts push their foot a little way into the sea.
 */
function shape(metres: Int16Array, rate: number, relief: number, steepest: number, gentle: number) {
  const plain = new Float32Array(metres.length);
  for (let i = 0; i < plain.length; i++) plain[i] = lift(metres[i]);
  const calm = blur(blur(plain, Math.round(rate * 0.9)), Math.round(rate * 0.9)), out = new Float32Array(plain.length);
  for (let i = 0; i < out.length; i++) {
    const a = plain[Math.max(0, i - 1)], b = plain[i], c = plain[Math.min(out.length - 1, i + 1)], level = b * 0.7 + (a + c) * 0.15;
    out[i] = metres[i] <= 0 ? 0 : Math.max(0.6, level + (level - calm[i]) * relief);
  }
  const up = steepest / rate, down = gentle / rate;
  for (let i = out.length - 2; i >= 0; i--) out[i] = Math.max(out[i], out[i + 1] - up);
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] - down);
  for (let i = 0; i < out.length; i++) if (metres[i] <= 0 && out[i] < 1.6) out[i] = 0;
  return out;
}

export function decodeRoute(file: RouteFile): Route {
  const metres = shorts(file.main), ground = shape(metres, RATE, 0.75, 21, 27), bed = new Float32Array(metres.length);
  const biomes = [...file.biomes];
  for (let i = 0; i < bed.length; i++) {
    if (metres[i] > 0) continue;
    if (ground[i] === 0) { bed[i] = Math.min(1, (-metres[i] / 5200) ** 0.55); continue; }
    let step = 1;
    while (step < 40 && !(metres[i - step] > 0) && !(metres[i + step] > 0)) step++;
    biomes[i] = file.biomes[metres[i - step] > 0 ? i - step : Math.min(biomes.length - 1, i + step)];
  }
  const kms = new Uint16Array(shorts(file.kms).buffer);
  return { ...file, biomes: biomes.join(""), metres, ground, bed: blur(bed, 3), kms, ridges: file.ridges.map((r, i) => shape(shorts(r), RIDGE_RATES[i], 0.5, 40, 40)), glow: Uint8Array.from(file.glow, Number) };
}

const at = (values: ArrayLike<number>, rate: number, t: number) => {
  const x = Math.max(0, Math.min(values.length - 1.001, (t + PRE) * rate)), i = Math.floor(x);
  return values[i] + (values[i + 1] - values[i]) * (x - i);
};
export const groundAt = (route: Route, t: number) => at(route.ground, RATE, t);
export const kmAt = (route: Route, t: number) => (t >= route.total ? route.km : Math.min(route.km, at(route.kms, 2, Math.max(0, t))));
export const glowAt = (route: Route, t: number) => at(route.glow, 2, t);
export const isWater = (route: Route, t: number) => { const b = route.biomes[Math.max(0, Math.min(route.biomes.length - 1, Math.round((t + PRE) * RATE)))]; return b === "s" || b === "l"; };
/** Highest ground between two times. */
export function crest(route: Route, from: number, to: number) {
  let best = 0;
  for (let i = Math.max(0, Math.floor((from + PRE) * RATE)); i <= Math.min(route.ground.length - 1, Math.ceil((to + PRE) * RATE)); i++) best = Math.max(best, route.ground[i]);
  return best;
}
/** [lng, lat] below the balloon. */
export function pointAt(route: Route, t: number): [number, number] {
  const x = Math.max(0, Math.min(route.path.length - 1.001, (t + PRE) * 2)), i = Math.floor(x), [a, b] = route.path[i], [c, d] = route.path[i + 1];
  const turn = ((c - a + 540) % 360) - 180;
  return [((a + turn * (x - i) + 540) % 360) - 180, b + (d - b) * (x - i)];
}
/** Compass course in degrees, 0 north, 90 east. */
export function courseAt(route: Route, t: number) {
  const [a, b] = pointAt(route, Math.max(0, t - 1.2)), [c, d] = pointAt(route, Math.min(route.total, t + 1.2)), rad = Math.PI / 180;
  const dl = (c - a) * rad, y = Math.sin(dl) * Math.cos(d * rad), x = Math.cos(b * rad) * Math.sin(d * rad) - Math.sin(b * rad) * Math.cos(d * rad) * Math.cos(dl);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
export const legAt = (route: Route, t: number) => { let i = 0; while (i + 1 < route.legs.length && route.legs[i + 1].t <= t) i++; return i; };

export async function loadData<T>(name: string): Promise<T> {
  const response = await fetch(`/balloon/${name}.json?v=${DATA_VERSION}`);
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<T>;
}

const loaded = new Map<string, Promise<Route>>();
/** Loads one route, once. A failed download may be tried again. */
export function loadRoute(id: string): Promise<Route> {
  let route = loaded.get(id);
  if (!route) {
    route = loadData<RouteFile>(id).then(decodeRoute);
    loaded.set(id, route);
    route.catch(() => loaded.delete(id));
  }
  return route;
}

export { ROUTE_INDEX, type RouteEntry };
