import * as THREE from "three";
import { cross, normalize, toLatLng, type Vec3 } from "@/components/globe/math";
import { MAPPING } from "./glsl";

/** One cloud of powder on the ground. */
export interface Splash {
  /** Unit vector. */
  at: Vec3;
  /** Radius of the dense part in radians. */
  size: number;
  /** Colour as a place on the ring. */
  place: number;
  seed: number;
  /** 1 for a full handful. */
  strength: number;
}

/**
 * Radius of a cloud in radians: larger for a wide country (breadth in degrees), and
 * larger still for every further hit from the same view.
 */
export const cloudSize = (breadth: number, views = 1) => ((5.5 + 3.4 * Math.sqrt(breadth)) * (1 + 0.15 * Math.min(4, views - 1)) * Math.PI) / 180;

const WIDTH = 2048, HEIGHT = 1024;
/** Grains fly this many radii far. */
const REACH = 2.3;
/** Seconds until a cloud has spread. */
const GROW = 0.55;

/**
 * Lays one cloud over what is there. Everything is measured on the sphere, so a
 * cloud is round at the poles too. Two colours meet at a place on the ring between
 * them, in streaks rather than in an even gradient.
 */
const FRAGMENT = /* glsl */ `
  ${MAPPING}
  uniform sampler2D uBase;
  uniform vec3 uAt, uEast, uNorth;
  uniform float uSize, uPlace, uSeed, uStrength, uGrow;
  varying vec2 vMap;
  float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
  float lumps(vec2 x) { return soft(x) * 0.55 + soft(x * 2.07 + 17.3) * 0.28 + soft(x * 4.21 + 5.1) * 0.17; }
  void main() {
    vec4 old = texture2D(uBase, vMap);
    gl_FragColor = old;
    vec3 p = offMap(vMap);
    float far = arc(p, uAt) / uSize;
    if (uStrength <= 0.0 || far > ${REACH.toFixed(2)}) return;
    vec3 q = p - uAt * dot(p, uAt);
    vec2 way = vec2(dot(q, uEast), dot(q, uNorth)) / max(length(q), 1e-6), at = way * far;
    vec2 seed = vec2(uSeed * 61.7, uSeed * 23.9 + 7.0);
    float large = lumps(at * 1.35 + seed), small = lumps(at * 4.6 + seed.yx + 9.0), ray = soft(way * 3.1 + seed + 31.0);
    // The edge runs out in lobes and tongues.
    float edge = (0.5 + 0.75 * large + 0.42 * ray * ray) * mix(0.12, 1.0, uGrow);
    float body = smoothstep(1.12, 0.3, far / edge) * (0.62 + 0.62 * small);
    // Loose powder that flew on.
    float drift = smoothstep(${REACH.toFixed(2)}, 0.5, far / mix(0.2, 1.0, uGrow)) * smoothstep(0.42, 0.86, small * 0.6 + ray * 0.5) * 0.3;
    // And crumbs, further out and fewer the further.
    vec2 grid = at * 6.5 + seed, cell = floor(grid), middle = 0.5 + (vec2(hash2(cell + 7.7), hash2(cell + 41.9)) - 0.5) * 0.56;
    float crumb = smoothstep(0.24, 0.1, length(fract(grid) - middle) / (0.3 + 0.95 * pow(hash2(cell + 3.1), 3.0))) * step(hash2(cell + 19.3), 0.5 * smoothstep(${REACH.toFixed(2)}, 0.5, far)) * step(far, mix(0.3, ${REACH.toFixed(2)}, uGrow));
    float fresh = clamp(max(body + drift * uGrow, crumb * 0.85), 0.0, 1.0) * uStrength;
    float share = fresh / max(fresh + old.a * (1.0 - fresh * 0.82), 1e-4);
    share = old.a < 0.004 ? 1.0 : smoothstep(0.12, 0.88, share + (small - 0.5) * 0.6 * min(1.0, old.a * 1.6));
    float before = placeIn(old), turn = wayBetween(before, uPlace), place = before + turn * share;
    float amount = 1.0 - (1.0 - old.a) * (1.0 - fresh);
    float spread = mix(old.b, 0.0, share) + abs(turn) * 4.0 * share * (1.0 - share) * min(1.0, old.a * 1.5);
    gl_FragColor = vec4(cos(place * TAU) * 0.5 + 0.5, sin(place * TAU) * 0.5 + 0.5, clamp(spread, 0.0, 1.0), amount);
  }`;

const target = () => new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });

/**
 * The powder lying on the globe, as an equirectangular picture on the graphics card:
 * red and green hold the colour, blue how mixed it is, alpha how much there is.
 * A throw redraws only the part around it, so nothing has to be uploaded.
 */
export class PowderMap {
  /** What the globe shows. */
  readonly uniform: { value: THREE.Texture };
  private readonly base = target();
  private readonly shown = target();
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly material: THREE.ShaderMaterial;
  private live: { splash: Splash; age: number } | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.uniform = { value: this.shown.texture };
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uBase: { value: null }, uAt: { value: new THREE.Vector3() }, uEast: { value: new THREE.Vector3() }, uNorth: { value: new THREE.Vector3() }, uSize: { value: 1 }, uPlace: { value: 0 }, uSeed: { value: 0 }, uStrength: { value: 0 }, uGrow: { value: 1 }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) } },
      vertexShader: "uniform vec4 uRect; varying vec2 vMap; void main() { vMap = mix(uRect.xy, uRect.zw, uv); gl_Position = vec4(vMap * 2.0 - 1.0, 0.0, 1.0); }",
      fragmentShader: FRAGMENT,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.wipe();
  }

  /** Back to white. */
  wipe() {
    this.live = null;
    const color = this.renderer.getClearColor(new THREE.Color()), alpha = this.renderer.getClearAlpha();
    this.renderer.setClearColor(0x808000, 0);
    for (const each of [this.base, this.shown]) { this.renderer.setRenderTarget(each); this.renderer.clear(true, false, false); }
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(color, alpha);
  }

  /** Lets a cloud spread. One that is still spreading is finished first. */
  throw(splash: Splash) {
    this.settle();
    this.live = { splash, age: 0 };
  }

  /** Lays a cloud down at once. */
  add(splash: Splash) {
    this.throw(splash);
    this.settle();
  }

  update(dt: number) {
    if (!this.live) return;
    this.live.age += dt / GROW;
    if (this.live.age >= 1) { this.settle(); return; }
    this.draw(this.shown, this.base, this.live.splash, 1 - (1 - this.live.age) ** 3);
  }

  dispose() {
    this.base.dispose();
    this.shown.dispose();
    this.material.dispose();
    (this.scene.children[0] as THREE.Mesh).geometry.dispose();
  }

  private settle() {
    if (!this.live) return;
    const { splash } = this.live;
    this.live = null;
    this.draw(this.shown, this.base, splash, 1);
    // Both pictures are the same again and ready for the next cloud.
    this.draw(this.base, this.shown, { ...splash, strength: 0 }, 1);
  }

  private draw(to: THREE.WebGLRenderTarget, from: THREE.WebGLRenderTarget, splash: Splash, grow: number) {
    const u = this.material.uniforms, { at, size } = splash;
    const east = normalize(Math.abs(at[1]) > 0.9999 ? [1, 0, 0] : [at[2], 0, -at[0]]), north = cross(at, east);
    u.uBase.value = from.texture;
    (u.uAt.value as THREE.Vector3).set(...at);
    (u.uEast.value as THREE.Vector3).set(...east);
    (u.uNorth.value as THREE.Vector3).set(...north);
    u.uSize.value = size; u.uPlace.value = splash.place; u.uSeed.value = splash.seed; u.uStrength.value = splash.strength; u.uGrow.value = grow;
    this.renderer.setRenderTarget(to);
    const clear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    for (const rect of rectsAround(at, size * REACH)) { (u.uRect.value as THREE.Vector4).set(...rect); this.renderer.render(this.scene, this.camera); }
    this.renderer.autoClear = clear;
    this.renderer.setRenderTarget(null);
  }
}

export type Rect = [number, number, number, number];

/** The part of the map a circle on the sphere can touch: one piece, or two where it crosses the date line. */
export function rectsAround(at: Vec3, radius: number): Rect[] {
  const { lat, lng } = toLatLng(at), high = (radius * 180) / Math.PI, y = (lat + 90) / 180, dy = high / 180 + 1 / HEIGHT;
  const south = Math.max(0, y - dy), north = Math.min(1, y + dy);
  const reach = Math.abs(lat) + high >= 89 ? 180 : (Math.asin(Math.min(1, Math.sin(radius) / Math.cos((lat * Math.PI) / 180))) * 180) / Math.PI;
  if (reach >= 179) return [[0, south, 1, north]];
  const x = (lng + 180) / 360, dx = reach / 360 + 1 / WIDTH, west = x - dx, east = x + dx;
  if (west < 0) return [[0, south, east, north], [west + 1, south, 1, north]];
  if (east > 1) return [[west, south, 1, north], [0, south, east - 1, north]];
  return [[west, south, east, north]];
}
