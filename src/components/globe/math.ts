/** Pure sphere maths for the 3D globe. No three.js in here, so it can be tested and used anywhere. */

export type Vec3 = [number, number, number];
export interface LatLng { lat: number; lng: number }

export const EARTH_RADIUS_KM = 6371.0088;
const RAD = Math.PI / 180;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Longitude folded into [-180, 180). */
export function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/** Matches the UV layout of THREE.SphereGeometry with an equirectangular texture. */
export function toVec3(lat: number, lng: number, radius = 1): Vec3 {
  const phi = lat * RAD, lambda = lng * RAD, c = Math.cos(phi);
  return [Math.cos(lambda) * c * radius, Math.sin(phi) * radius, -Math.sin(lambda) * c * radius];
}

export function toLatLng([x, y, z]: Vec3): LatLng {
  const r = Math.hypot(x, y, z) || 1;
  return { lat: Math.asin(clamp(y / r, -1, 1)) / RAD, lng: wrapLng(Math.atan2(-z, x) / RAD) };
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function normalize(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Central angle in radians between two unit vectors; stable for tiny and for antipodal angles. */
export function angleBetween(a: Vec3, b: Vec3): number {
  const c = cross(a, b);
  return Math.atan2(Math.hypot(c[0], c[1], c[2]), dot(a, b));
}

export function distanceKm(a: LatLng, b: LatLng): number {
  return angleBetween(toVec3(a.lat, a.lng), toVec3(b.lat, b.lng)) * EARTH_RADIUS_KM;
}

/** Any unit vector perpendicular to `a`. */
function perpendicular(a: Vec3): Vec3 {
  return normalize(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
}

/** Rotates `v` around the unit axis `k` by `angle` radians. */
export function rotateAround(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(k, v) * (1 - c), x = cross(k, v);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}

/** Point on the great circle from a to b (unit vectors). Antipodes pick one fixed route. */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const angle = angleBetween(a, b);
  if (angle < 1e-7) return a;
  const c = cross(a, b);
  const axis = Math.hypot(c[0], c[1], c[2]) < 1e-9 ? perpendicular(a) : normalize(c);
  return rotateAround(a, axis, angle * t);
}

/** Apex height of an arc in globe radii: flat for neighbours, high for the far side. */
export function arcHeight(angle: number): number {
  return 0.015 + 0.42 * Math.pow(angle / Math.PI, 1.15);
}

/** Points of a raised great-circle arc. */
export function arcPoints(a: Vec3, b: Vec3, steps = 64, base = 1.002): Vec3[] {
  const height = arcHeight(angleBetween(a, b));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, p = slerp(a, b, t), r = base + height * Math.sin(Math.PI * t);
    return [p[0] * r, p[1] * r, p[2] * r] as Vec3;
  });
}

/** Nearest hit of a ray with a sphere around the origin, or null. */
export function raySphere(origin: Vec3, direction: Vec3, radius = 1): Vec3 | null {
  const d = normalize(direction), b = dot(origin, d), c = dot(origin, origin) - radius * radius, h = b * b - c;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  if (t < 0) return null;
  return [origin[0] + d[0] * t, origin[1] + d[1] * t, origin[2] + d[2] * t];
}

/** Exponential easing that behaves the same at every frame rate. */
export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
/** Like `damp` for longitudes: takes the short way round. */
export const dampLng = (from: number, to: number, rate: number, dt: number) => wrapLng(from + wrapLng(to - from) * (1 - Math.exp(-rate * dt)));
