import * as THREE from "three";
import type { Vec3 } from "@/components/globe/math";
import type { Rgb } from "./powders";

/** Powder in the air: a handful flying from the bowl, and the cloud it bursts into. The graphics card moves every grain. */

/** Grains and puffs alive at the same time, all clouds together. */
export const CAPACITY = 240;
const FLIGHT = 40, FLYING_PUFFS = 10, CLOUD = 104, CLOUD_PUFFS = 16;
/** Seconds from the hand to the ground. */
export const FLIGHT_SECONDS = 0.35;

const VERTEX = /* glsl */ `
  attribute vec3 aWay, aTint;
  // Birth, life, size in pixels, kind: 0 grain, 1 puff, 2 grain in flight, 3 puff in flight.
  attribute vec4 aInfo;
  attribute float aDice;
  uniform float uTime, uRatio;
  varying vec3 vTint; varying float vShown, vSoft, vTurn;
  void main() {
    float t = (uTime - aInfo.x) / aInfo.y, kind = aInfo.w;
    vTint = aTint; vSoft = mod(kind, 2.0); vTurn = aDice; vShown = 0.0;
    gl_PointSize = 0.0;
    if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 p; float grow = 1.0;
    if (kind > 1.5) {
      // A curve that rises towards the viewer and drops onto the ground.
      vec3 high = mix(position, aWay, 0.55) + normalize(aWay) * 0.22;
      float u = t * t * (1.6 - 0.6 * t);
      p = mix(mix(position, high, u), mix(high, aWay, u), u);
      vec3 off = vec3(fract(aDice * 7.13), fract(aDice * 13.7), fract(aDice * 29.1)) - 0.5;
      p += off * (vSoft > 0.5 ? 0.045 : 0.11) * sin(3.14159 * min(1.0, u * 1.05)) + off * 0.015;
      vShown = smoothstep(0.0, 0.12, t);
      grow = mix(0.7, 1.15, t);
    } else {
      vec3 up = normalize(position);
      // Air stops powder quickly, then it sinks.
      float s = (1.0 - exp(-4.2 * t)) / 0.985;
      p = position + aWay * s - up * dot(aWay, up) * t * t * 0.95;
      vShown = kind > 0.5 ? smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.5) : smoothstep(1.0, 0.6, t);
      grow = kind > 0.5 ? 0.45 + 0.75 * s : 1.0 - 0.45 * t;
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_PointSize = aInfo.z * grow * uRatio;
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 vTint; varying float vShown, vSoft, vTurn;
  float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 at = gl_PointCoord - 0.5;
    float far = length(at) * 2.0, shown;
    vec3 color = vTint;
    if (vSoft > 0.5) {
      float lump = soft(gl_PointCoord * 4.0 + vTurn * 91.0) * 0.65 + soft(gl_PointCoord * 9.0 + vTurn * 37.0) * 0.35;
      shown = smoothstep(1.0, 0.15, far + (lump - 0.5) * 0.9) * 0.62 * vShown;
      // Lit from the upper left, like the globe.
      color *= 0.92 + 0.3 * (0.5 - at.x - at.y) * lump;
    } else shown = smoothstep(1.0, 0.7, far) * vShown;
    if (shown < 0.02) discard;
    gl_FragColor = vec4(color, shown);
    #include <colorspace_fragment>
  }`;

export class Burst {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly from = new Float32Array(CAPACITY * 3);
  private readonly way = new Float32Array(CAPACITY * 3);
  private readonly tint = new Float32Array(CAPACITY * 3);
  private readonly info = new Float32Array(CAPACITY * 4).fill(-10);
  private readonly dice = new Float32Array(CAPACITY);
  private next = 0;
  private busyUntil = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.from, 3));
    geometry.setAttribute("aWay", new THREE.BufferAttribute(this.way, 3));
    geometry.setAttribute("aTint", new THREE.BufferAttribute(this.tint, 3));
    geometry.setAttribute("aInfo", new THREE.BufferAttribute(this.info, 4));
    geometry.setAttribute("aDice", new THREE.BufferAttribute(this.dice, 1));
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uRatio: { value: 1 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.points.visible = false;
  }

  update(time: number, ratio: number) {
    this.points.visible = time < this.busyUntil;
    this.points.material.uniforms.uTime.value = time;
    this.points.material.uniforms.uRatio.value = ratio;
  }

  /** A handful of powder from the bowl to the ground. */
  fly(from: Vec3, to: Vec3, tint: Rgb, time: number) {
    for (let i = 0; i < FLIGHT; i++) {
      // A thick head, and a tail that gets thinner.
      const puff = i < FLYING_PUFFS, behind = puff ? i / FLYING_PUFFS : Math.random() ** 1.3, late = behind * 0.09;
      this.put(from, to, tint, [time + late, FLIGHT_SECONDS - late * 0.45, puff ? 46 - behind * 28 + Math.random() * 8 : 2 + Math.random() * 3.6, puff ? 3 : 2]);
    }
    this.send(time + FLIGHT_SECONDS);
  }

  /** The cloud where it lands. `reach` is its radius in world units, `size` the same in pixels. */
  burst(at: Vec3, tint: Rgb, reach: number, size: number, time: number) {
    const up = new THREE.Vector3(...at).normalize(), east = new THREE.Vector3(up.z, 0, -up.x);
    if (east.lengthSq() < 1e-6) east.set(1, 0, 0);
    east.normalize();
    const north = up.clone().cross(east), start: Vec3 = [up.x * 1.004, up.y * 1.004, up.z * 1.004];
    for (let i = 0; i < CLOUD; i++) {
      const puff = i < CLOUD_PUFFS, angle = Math.random() * Math.PI * 2, out = (puff ? Math.random() ** 0.6 * 0.72 : 0.3 + Math.random() ** 0.8 * 1.35) * reach, high = (puff ? 0.14 + Math.random() * 0.5 : 0.15 + Math.random() * 0.95) * reach;
      const way: Vec3 = [0, 0, 0];
      way[0] = east.x * Math.cos(angle) * out + north.x * Math.sin(angle) * out + up.x * high;
      way[1] = east.y * Math.cos(angle) * out + north.y * Math.sin(angle) * out + up.y * high;
      way[2] = east.z * Math.cos(angle) * out + north.z * Math.sin(angle) * out + up.z * high;
      this.put(start, way, tint, [time, puff ? 0.6 + Math.random() * 0.6 : 0.5 + Math.random() * 0.7, puff ? size * (0.6 + Math.random() * 0.55) : 2 + Math.random() ** 2 * 5, puff ? 1 : 0]);
    }
    this.send(time + 1.2);
  }

  private put(from: Vec3, way: Vec3, [r, g, b]: Rgb, info: [number, number, number, number]) {
    const i = this.next, light = 0.82 + Math.random() * 0.36;
    this.next = (i + 1) % CAPACITY;
    this.from.set(from, i * 3);
    this.way.set(way, i * 3);
    this.tint.set([r * light, g * light, b * light], i * 3);
    this.info.set(info, i * 4);
    this.dice[i] = Math.random();
  }

  private send(until: number) {
    this.busyUntil = Math.max(this.busyUntil, until);
    for (const name of ["position", "aWay", "aTint", "aInfo", "aDice"]) (this.points.geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
  }
}
