import * as THREE from "three";
import { mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { toVec3, wrapLng, type Vec3 } from "@/components/globe/math";
import { PAPER } from "./paper";

/**
 * The Earth as a paper globe: cream gores folded along the meridians, the
 * continents glued on in rose, borders pressed into them. Only the coast and
 * relief masks of the shared globe are needed; everything else is painted here.
 */

const TEXTURES = "/geo/globe/";
/** Width of one gore in degrees. */
const GORE = 15;

export interface PaperShared {
  /** Direction of the light, from the upper left of the viewer. */
  uSun: { value: THREE.Vector3 };
  /** World length of one CSS pixel on the nearest part of the globe. */
  uPixel: { value: number };
}

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vPos;
void main() { vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tCoast, tRelief;
uniform vec3 uSun, uSea, uLand, uShade, uRim;
uniform float uPixel;
varying vec2 vUv;
varying vec3 vPos;
${NOISE}
const float GORE = ${((GORE * Math.PI) / 180).toFixed(8)};

void main() {
  vec3 n = normalize(vPos), view = normalize(cameraPosition - vPos);
  vec3 east = normalize(vec3(n.z + 1e-5, 0.0, -n.x)), north = cross(n, east);
  float cosLat = max(0.06, sqrt(1.0 - n.y * n.y));

  float c = texture2D(tCoast, vUv).r;
  float w = max(fwidth(c) * 0.75, 0.02);
  float land = smoothstep(0.5 - w, 0.5 + w, c);

  // Every step below is measured in pixels, so the paper keeps its thickness at any zoom.
  vec3 along = uSun - n * dot(n, uSun);
  along /= max(0.35, length(along));
  vec2 light = vec2(dot(along, east) / (6.2831853 * cosLat), dot(along, north) / 3.1415927) * uPixel;
  float texel = uPixel * 651.9;
  float soft = log2(max(1.0, texel * 5.0)), fine = log2(max(1.0, texel * 1.2));
  // The shadow the raised land throws on the sea, and its lit and its shaded edge.
  float shadow = textureLod(tCoast, vUv + light * 4.5, soft).r * (1.0 - land);
  float lit = land * (1.0 - textureLod(tCoast, vUv + light * 1.7, fine).r);
  float dim = land * (1.0 - textureLod(tCoast, vUv - light * 1.7, fine).r);

  // Embossing: the land swells a little from its edge, mountains a little more.
  float wide = log2(max(1.0, texel * 9.0)), reach = exp2(wide) / 4096.0 * 1.1;
  float gx = textureLod(tCoast, vUv + vec2(reach, 0.0), wide).r - textureLod(tCoast, vUv - vec2(reach, 0.0), wide).r;
  float gy = textureLod(tCoast, vUv + vec2(0.0, reach * 2.0), wide).r - textureLod(tCoast, vUv - vec2(0.0, reach * 2.0), wide).r;
  vec2 step2 = vec2(1.0 / 2048.0, 1.0 / 1024.0) * max(1.6, texel * 0.8);
  float hx = texture2D(tRelief, vUv + vec2(step2.x, 0.0)).r - texture2D(tRelief, vUv - vec2(step2.x, 0.0)).r;
  float hy = texture2D(tRelief, vUv + vec2(0.0, step2.y)).r - texture2D(tRelief, vUv - vec2(0.0, step2.y)).r;
  vec2 slope = vec2(gx, gy) * 0.34 + vec2(hx, hy) * 0.95 * land;
  slope /= 1.0 + 1.4 * length(slope);

  // Folded along the meridians, like the gores of a paper globe.
  float turn = atan(-n.z, n.x) / GORE, middle = (floor(turn) + 0.5) * GORE;
  vec3 facet = vec3(cos(middle) * cosLat, n.y, -sin(middle) * cosLat);
  vec3 folded = normalize(mix(n, facet, 0.72) - east * slope.x - north * slope.y);
  float fold = min(fract(turn), 1.0 - fract(turn)) * GORE * cosLat / uPixel;

  float fibre = (noise(n * 95.0) - 0.5) * 0.5 + (noise(n * vec3(410.0, 620.0, 410.0)) - 0.5) * 0.5;
  vec3 color = mix(uSea, uLand, land);
  color *= 1.0 + fibre * 0.055;
  color = mix(color, color * uShade, shadow * 0.62);

  float sun = dot(folded, uSun);
  float day = smoothstep(-0.35, 0.95, sun);
  color *= mix(uShade * 0.86, vec3(1.055, 1.03, 1.0), day);
  color *= 1.0 + lit * 0.2 - dim * 0.16;
  color *= 1.0 - 0.07 * smoothstep(1.4, 0.2, fold);

  // The edge of the ball turns away into the evening.
  float edge = 1.0 - max(dot(n, view), 0.0);
  color = mix(color, color * uShade * 0.62, pow(edge, 3.4) * 0.8);
  color += uRim * pow(edge, 5.0) * smoothstep(-0.1, 0.8, dot(n, uSun)) * 0.5;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

const LINE_VERTEX = /* glsl */ `
attribute vec3 aSide;
uniform float uPixel, uWidth;
varying vec3 vPos;
varying float vAcross;
void main() {
  vAcross = length(aSide) > 0.0 ? sign(aSide.x + aSide.y * 1.37 + aSide.z * 2.11) : 0.0;
  vPos = position + aSide * uPixel * uWidth * 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
}`;

/** Flat ribbons along lines of [lng, lat]; the shader gives them the same width at every zoom. */
export function lineGeometry(lines: readonly (readonly (readonly number[])[])[], radius: number): THREE.BufferGeometry {
  const position: number[] = [], side: number[] = [], index: number[] = [];
  const at = ([lng, lat]: readonly number[]) => new THREE.Vector3(...toVec3(lat, lng));
  const before = new THREE.Vector3(), after = new THREE.Vector3(), way = new THREE.Vector3();
  for (const line of lines) {
    if (line.length < 2) continue;
    const points = line.map(at), start = position.length / 3;
    points.forEach((p, i) => {
      before.copy(p).sub(points[Math.max(0, i - 1)]).normalize();
      after.copy(points[Math.min(points.length - 1, i + 1)]).sub(p).normalize();
      way.copy(before).add(after);
      if (way.lengthSq() < 1e-8) way.copy(after.lengthSq() ? after : before);
      way.normalize().cross(p).normalize();
      for (const k of [1, -1]) { position.push(p.x * radius, p.y * radius, p.z * radius); side.push(way.x * k, way.y * k, way.z * k); }
      if (i) { const k = start + i * 2; index.push(k - 2, k, k - 1, k, k + 1, k - 1); }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 3));
  geometry.setIndex(index);
  return geometry;
}

export class PaperEarth {
  readonly group = new THREE.Group();
  readonly shared: PaperShared;
  /** Resolves once the globe can be shown; rejects when a file is missing. */
  readonly ready: Promise<void>;
  private readonly material: THREE.ShaderMaterial;
  private borders: THREE.Mesh | null = null;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, shared: PaperShared, options: { borders: boolean }) {
    this.shared = shared;
    const blank = new THREE.Texture();
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        tCoast: { value: blank }, tRelief: { value: blank }, uSun: shared.uSun, uPixel: shared.uPixel,
        uSea: { value: new THREE.Color(PAPER.cream) }, uLand: { value: new THREE.Color(PAPER.rose) }, uShade: { value: new THREE.Color(PAPER.shade) }, uRim: { value: new THREE.Color(PAPER.rim) },
      },
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 144, 72), this.material);
    this.group.add(ball);
    this.group.visible = false;

    const loader = new THREE.TextureLoader(), anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const load = async (uniform: string, file: string) => {
      const texture = await loader.loadAsync(`${TEXTURES}${file}.webp`);
      if (this.disposed) { texture.dispose(); return; }
      texture.wrapS = THREE.RepeatWrapping;
      texture.anisotropy = anisotropy;
      texture.format = THREE.RedFormat;
      renderer.initTexture(texture);
      this.material.uniforms[uniform].value = texture;
    };
    this.ready = Promise.all([load("tCoast", "coast"), load("tRelief", "relief"), options.borders ? this.loadBorders() : undefined]).then(() => { this.group.visible = true; });
  }

  /** GPU memory goes with the stage; this only stops late downloads. */
  dispose() { this.disposed = true; }

  private async loadBorders() {
    const response = await fetch("/geo/countries-50m.json");
    if (!response.ok) throw new Error(`Could not load the borders (${response.status})`);
    const world = await response.json() as Topology<{ countries: GeometryCollection }>;
    if (this.disposed) return;
    const lines = mesh(world, world.objects.countries, (a, b) => a !== b).coordinates;
    this.borders = new THREE.Mesh(lineGeometry(lines, 1.0004), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      uniforms: { uPixel: this.shared.uPixel, uWidth: { value: 1.5 }, uColor: { value: new THREE.Color(PAPER.border) } },
      vertexShader: LINE_VERTEX,
      fragmentShader: `uniform vec3 uColor; varying vec3 vPos; varying float vAcross;
        void main() {
          float facing = dot(normalize(vPos), normalize(cameraPosition - vPos));
          gl_FragColor = vec4(uColor, smoothstep(1.0, 0.45, abs(vAcross)) * smoothstep(0.02, 0.3, facing) * 0.62);
          #include <colorspace_fragment>
        }`,
    }));
    this.borders.renderOrder = 1;
    this.group.add(this.borders);
  }
}

/** Unit vector straight up from a place, for things that stand on the globe. */
export const upAt = (lat: number, lng: number): Vec3 => toVec3(lat, wrapLng(lng));
