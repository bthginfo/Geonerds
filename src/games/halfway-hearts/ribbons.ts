import * as THREE from "three";
import { cross, normalize, rotateAround, slerp, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import type { PaperShared } from "./paper-earth";

/** The quads are wider than the ribbon, so that its shadow has room beside it. */
const ROOM = 2.4;

const VERTEX = /* glsl */ `
attribute vec3 aSide;
attribute vec2 aPlace;
uniform vec3 uSun;
uniform float uPixel, uWidth;
varying vec2 vPlace;
varying vec3 vNormal, vWorld;
varying float vLean;
void main() {
  vPlace = aPlace;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec3 across = normalize(mat3(modelMatrix) * aSide);
  vec3 light = uSun - vNormal * dot(uSun, vNormal);
  vLean = dot(across, light / max(0.3, length(light))) * sign(aPlace.x);
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.xyz += across * uPixel * uWidth * ${(ROOM / 2).toFixed(2)};
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uPixel, uWidth, uHead, uTail, uTotal, uDash, uOpacity, uShadow;
varying vec2 vPlace;
varying vec3 vNormal, vWorld;
varying float vLean;
float sheet(float x, float along, float blur) {
  float body = smoothstep(1.0 + blur, 1.0 - blur, abs(x));
  if (uDash > 0.0) {
    // Dashes with a whole number of steps, so a ring closes without a seam.
    float steps = max(3.0, floor(uTotal / (uPixel * uDash) + 0.5)), s = fract(along / uTotal * steps) - 0.5;
    float edge = blur * uWidth / (2.0 * uDash);
    body *= smoothstep(0.29 + edge, 0.29 - edge, abs(s));
  }
  return body;
}
void main() {
  if (vPlace.y > uHead * uTotal || vPlace.y < uTail * uTotal) discard;
  float x = vPlace.x * ${ROOM.toFixed(2)}, soft = 1.0 / uWidth;
  float body = sheet(x, vPlace.y, soft);
  float fall = sheet(x + vLean * 3.2 / uWidth * 2.0, vPlace.y, 0.55) * uShadow;
  // Satin: one side catches the light, the edges turn away.
  vec3 color = uColor * (1.0 + 0.3 * vLean * x - 0.16 * x * x + 0.1);
  float facing = smoothstep(0.0, 0.22, dot(vNormal, normalize(cameraPosition - vWorld)));
  float alpha = body + fall * (1.0 - body);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.16, 0.01, 0.05), color, body / alpha), alpha * uOpacity * facing);
  #include <colorspace_fragment>
}`;

interface RibbonOptions {
  color: string;
  /** Width in CSS pixels, the same at every zoom. */
  width: number;
  /** Length of one dash with its gap in pixels; a full line without it. */
  dash?: number;
  shadow?: number;
  /** Points lie in a plane instead of on the globe. */
  flat?: boolean;
  order?: number;
}

/** Paper ribbon along a line of points, laid out bit by bit through `head`. */
export class Ribbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(points: readonly Vec3[], shared: PaperShared, { color, width, dash = 0, shadow = 0.42, flat = false, order = 3 }: RibbonOptions) {
    const n = points.length, position = new Float32Array(n * 6), side = new Float32Array(n * 6), normal = new Float32Array(n * 6), place = new Float32Array(n * 4), index: number[] = [];
    const closed = distance(points[0], points[n - 1]) < 1e-6;
    let total = 0;
    points.forEach((p, i) => {
      if (i) total += distance(p, points[i - 1]);
      const before = points[i ? i - 1 : closed ? n - 2 : 0], after = points[i < n - 1 ? i + 1 : closed ? 1 : n - 1];
      const up: Vec3 = flat ? [0, 0, 1] : normalize(p);
      const across = normalize(cross([after[0] - before[0], after[1] - before[1], after[2] - before[2]], up));
      for (const k of [0, 1]) {
        const sign = k ? -1 : 1, at = (i * 2 + k) * 3;
        for (let axis = 0; axis < 3; axis++) { position[at + axis] = p[axis]; side[at + axis] = across[axis] * sign; normal[at + axis] = up[axis]; }
        place[(i * 2 + k) * 2] = sign;
        place[(i * 2 + k) * 2 + 1] = total;
      }
      if (i) { const v = i * 2; index.push(v - 2, v, v - 1, v, v + 1, v - 1); }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute("aSide", new THREE.BufferAttribute(side, 3));
    geometry.setAttribute("aPlace", new THREE.BufferAttribute(place, 2));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        uSun: shared.uSun, uPixel: shared.uPixel, uColor: { value: new THREE.Color(color) }, uWidth: { value: width }, uDash: { value: dash }, uTotal: { value: Math.max(1e-6, total) },
        uHead: { value: 1 }, uTail: { value: 0 }, uOpacity: { value: 1 }, uShadow: { value: shadow },
      },
    }));
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
  }

  /** How much of it lies on the paper, from 0 to 1. */
  set head(value: number) { this.mesh.material.uniforms.uHead.value = value; }
  set opacity(value: number) { this.mesh.material.uniforms.uOpacity.value = value; this.mesh.visible = value > 0.003; }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lift = (p: Vec3, radius: number): Vec3 => [p[0] * radius, p[1] * radius, p[2] * radius];

/** Points of the shortest way between two unit vectors, just above the paper. */
export function wayPoints(a: Vec3, b: Vec3, radius = 1.0035): Vec3[] {
  const angle = Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), n = Math.max(8, Math.ceil(angle * 60));
  return Array.from({ length: n + 1 }, (_, i) => lift(slerp(a, b, i / n), radius));
}

/** A circle on the globe: everything that is `angle` away from the centre. */
export function circlePoints(centre: Vec3, angle: number, radius = 1.003): Vec3[] {
  const start = rotateAround(centre, normalize(cross(centre, Math.abs(centre[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), angle);
  return Array.from({ length: 121 }, (_, i) => lift(rotateAround(start, centre, (i / 120) * 2 * Math.PI), radius));
}

/** A line of latitude all the way round. */
export function parallelPoints(lat: number, from: number, radius = 1.003): Vec3[] {
  return Array.from({ length: 241 }, (_, i) => lift(toVec3(lat, from + (i / 240) * 360), radius));
}

/** Straight up from the ground, for things that stand there. */
export const groundAt = (point: LatLng, radius = 1): Vec3 => lift(toVec3(point.lat, point.lng), radius);
