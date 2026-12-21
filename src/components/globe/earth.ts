import * as THREE from "three";
import { clamp, wrapLng, type Vec3 } from "./math";

const BASE = "/geo/globe/";

export interface EarthOptions {
  /** Segments around the equator (half as many from pole to pole). */
  segments?: number;
  /** Mountains rise by this share of the radius at 7,000 m. 0 = shading only. */
  lift?: number;
  /** 0 = no night side and no city lights, 1 = full night. */
  night?: number;
  /** Strength of the relief shading. */
  relief?: number;
}

const VERTEX = /* glsl */ `
uniform sampler2D tRelief;
uniform float uLift;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec3 n = normalize(position);
  vPos = n;
  float h = texture2D(tRelief, uv).r;
  vec4 world = modelMatrix * vec4(n * (1.0 + h * h * uLift), 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tLand, tCoast, tSea, tLights, tRelief;
uniform vec3 uSun;
uniform float uNight, uRelief, uTime;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vWorld;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float height(vec2 uv) { float h = texture2D(tRelief, uv).r; return h * h; }

void main() {
  vec3 n = normalize(vPos);
  vec3 view = normalize(cameraPosition - vWorld);
  float camDist = length(cameraPosition - vWorld);

  // Coast: a soft ramp in the texture, thresholded at screen resolution, stays crisp at any zoom.
  float c = texture2D(tCoast, vUv).r;
  float w = max(fwidth(c) * 0.75, 0.02);
  float land = smoothstep(0.5 - w, 0.5 + w, c);
  float shore = textureLod(tCoast, vUv, 2.5).r * 0.45 + textureLod(tCoast, vUv, 4.5).r * 0.55;

  // Relief from the height map.
  vec3 east = normalize(vec3(n.z + 1e-5, 0.0, -n.x));
  vec3 north = cross(n, east);
  vec2 px = vec2(1.0 / 2048.0, 1.0 / 1024.0) * 1.3;
  float hx = height(vUv + vec2(px.x, 0.0)) - height(vUv - vec2(px.x, 0.0));
  float hy = height(vUv + vec2(0.0, px.y)) - height(vUv - vec2(0.0, px.y));
  float cosLat = max(0.2, sqrt(1.0 - n.y * n.y));
  // Steep walls saturate instead of turning black.
  vec2 slope = vec2(hx / cosLat, hy) * uRelief * land;
  slope /= 1.0 + 1.1 * length(slope);
  vec3 bump = normalize(n - east * slope.x - north * slope.y);

  // Fine grain keeps close-ups from looking blurred.
  float close = smoothstep(0.9, 0.15, camDist);
  float grain = (noise(vPos * 420.0) - 0.5) * 0.65 + (noise(vPos * 1100.0) - 0.5) * 0.35;

  vec3 ground = texture2D(tLand, vUv).rgb;
  float grey = dot(ground, vec3(0.3, 0.59, 0.11));
  ground = mix(vec3(grey), ground, 1.22) * 1.75 + vec3(0.012, 0.016, 0.006);
  ground *= 1.0 + grain * 0.5 * close;
  // Thin sandy rim where land meets water.
  ground = mix(ground, ground * 1.25 + vec3(0.05, 0.045, 0.03), smoothstep(0.92, 0.5, c) * 0.6);

  float depth = texture2D(tSea, vUv).r;
  vec3 water = mix(vec3(0.008, 0.032, 0.11), vec3(0.018, 0.13, 0.33), smoothstep(0.02, 0.55, depth));
  water = mix(water, vec3(0.03, 0.34, 0.47), smoothstep(0.04, 0.75, shore) * 0.8);
  water *= 1.0 + grain * 0.12 * close;

  float ripple = noise(vPos * 90.0 + vec3(uTime * 0.12)) + noise(vPos * 230.0 - vec3(uTime * 0.2)) * 0.6;
  vec3 waveN = normalize(n + (ripple - 0.8) * 0.035 * (east + north));
  vec3 halfway = normalize(uSun + view);
  float glint = pow(max(dot(waveN, halfway), 0.0), 70.0) * 0.11 + pow(max(dot(waveN, halfway), 0.0), 14.0) * 0.025;

  float sun = dot(n, uSun);
  float facing = dot(bump, uSun);
  float day = smoothstep(-0.14, 0.26, sun);
  float lightLand = mix(1.0, 0.0, uNight) * 0.34 + clamp(facing * 0.85 + 0.15, 0.0, 1.0);
  float lightSea = mix(1.0, 0.0, uNight) * 0.34 + clamp(sun * 0.85 + 0.15, 0.0, 1.0);

  vec3 dayColor = mix(water * lightSea + vec3(1.0, 0.93, 0.8) * glint * day, ground * lightLand, land);
  vec3 color = dayColor;
  if (uNight > 0.0) {
    // Warm band along the terminator, moonlit base and city lights beyond it.
    dayColor *= mix(vec3(1.35, 0.72, 0.42), vec3(1.0), smoothstep(-0.02, 0.35, sun));
    vec3 nightColor = mix(water * vec3(0.34, 0.42, 0.62) + vec3(0.002, 0.004, 0.012), ground * vec3(0.10, 0.125, 0.2) * (0.6 + 0.6 * dot(bump, n)), land);
    float lights = texture2D(tLights, vUv).r;
    lights = lights * lights * 1.5 + lights * 0.35;
    nightColor += vec3(1.0, 0.62, 0.24) * lights * (1.0 - 0.45 * close) * (0.85 + 0.3 * noise(vPos * 300.0 + uTime * 0.6));
    color = mix(nightColor, dayColor, mix(1.0, day, uNight));
  }

  // Air: blue haze towards the horizon.
  float rim = pow(1.0 - max(dot(n, view), 0.0), 3.2);
  color = mix(color, vec3(0.22, 0.52, 1.0) * mix(1.0, 0.25 + 0.9 * day, uNight), rim * 0.62);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

const AIR_VERTEX = /* glsl */ `
varying vec3 vPos;
void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Brightness follows how close the view ray passes to the surface, so the glow hugs the limb from any distance.
const AIR_FRAGMENT = /* glsl */ `
uniform vec3 uSun; uniform float uNight, uThickness;
varying vec3 vPos;
void main() {
  vec3 dir = normalize(vPos - cameraPosition);
  float t = -dot(cameraPosition, dir);
  vec3 nearest = cameraPosition + dir * max(t, 0.0);
  float alt = max(length(nearest) - 1.0, 0.0) / uThickness;
  float glow = exp(-alt * 5.5) * smoothstep(1.0, 0.7, alt);
  float day = mix(1.0, 0.12 + 0.95 * smoothstep(-0.3, 0.4, dot(normalize(nearest), uSun)), uNight);
  vec3 color = mix(vec3(0.16, 0.42, 1.0), vec3(0.62, 0.86, 1.0), exp(-alt * 16.0));
  gl_FragColor = vec4(color * glow * day, 1.0);
  #include <colorspace_fragment>
}`;

export class Earth {
  readonly group = new THREE.Group();
  readonly sun = new THREE.Vector3(1, 0.4, 0.3).normalize();
  /** Resolves once every texture is decoded; rejects when one cannot be loaded. */
  readonly ready: Promise<void>;
  readonly triangles: number;
  private readonly material: THREE.ShaderMaterial;
  private heights: Uint8ClampedArray | null = null;
  private readonly lift: number;
  private disposed = false;

  constructor(renderer: THREE.WebGLRenderer, options: EarthOptions = {}) {
    const segments = options.segments ?? 128;
    this.lift = options.lift ?? 0;
    const blank = new THREE.Texture();
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        tLand: { value: blank }, tCoast: { value: blank }, tSea: { value: blank }, tLights: { value: blank }, tRelief: { value: blank },
        uSun: { value: this.sun }, uNight: { value: options.night ?? 0 }, uRelief: { value: options.relief ?? 9 }, uLift: { value: this.lift }, uTime: { value: 0 },
      },
    });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1, segments, segments / 2), this.material);
    const thickness = 0.16;
    const air = new THREE.Mesh(
      new THREE.SphereGeometry(1 + thickness, 64, 32),
      new THREE.ShaderMaterial({
        vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uSun: { value: this.sun }, uNight: { value: options.night ?? 0 }, uThickness: { value: thickness } },
      }),
    );
    this.group.add(globe, air);
    this.group.visible = false;
    this.triangles = (globe.geometry.index!.count + air.geometry.index!.count) / 3;

    const loader = new THREE.TextureLoader();
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const load = async (uniform: string, file: string, grey: boolean) => {
      const texture = await loader.loadAsync(`${BASE}${file}.webp`);
      if (this.disposed) { texture.dispose(); return; }
      texture.wrapS = THREE.RepeatWrapping;
      texture.anisotropy = anisotropy;
      if (grey) texture.format = THREE.RedFormat; else texture.colorSpace = THREE.SRGBColorSpace;
      if (file === "relief" && this.lift > 0) this.readHeights(texture.image as HTMLImageElement);
      renderer.initTexture(texture);
      this.material.uniforms[uniform].value = texture;
    };
    this.ready = Promise.all([
      load("tLand", "land", false), load("tCoast", "coast", true), load("tSea", "sea", true), load("tRelief", "relief", true),
      ...(options.night ? [load("tLights", "lights", true)] : []),
    ]).then(() => { this.group.visible = true; });
  }

  update(time: number) { this.material.uniforms.uTime.value = time; }

  /** Radius of the drawn surface at a place (1 plus the lifted terrain). */
  radiusAt(lat: number, lng: number): number {
    if (!this.heights) return 1;
    const x = Math.floor(((wrapLng(lng) + 180) / 360) * 512) % 512, y = clamp(Math.floor(((90 - lat) / 180) * 256), 0, 255);
    const h = this.heights[(y * 512 + x) * 4] / 255;
    return 1 + h * h * this.lift;
  }

  setSun([x, y, z]: Vec3) { this.sun.set(x, y, z).normalize(); }

  /** GPU memory goes with the stage; this only stops late texture loads. */
  dispose() { this.disposed = true; }

  private readHeights(image: HTMLImageElement) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, 512, 256);
    this.heights = context.getImageData(0, 0, 512, 256).data;
  }
}

/** One draw call of stars with varied size, tint and a slow twinkle. */
export class Stars {
  readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;
  constructor(count = 1600, radius = 40) {
    const position = new Float32Array(count * 3), look = new Float32Array(count * 3);
    // Fixed sequence: the same sky every time.
    let state = 7;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    for (let i = 0; i < count; i++) {
      const y = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      position.set([Math.cos(a) * r * radius, y * radius, Math.sin(a) * r * radius], i * 3);
      look.set([0.8 + Math.pow(random(), 6) * 2.6, random(), random() * 6.28], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("look", new THREE.BufferAttribute(look, 3));
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) } },
      vertexShader: `attribute vec3 look; uniform float uTime, uScale; varying vec3 vColor;
        void main() { float twinkle = 0.75 + 0.25 * sin(uTime * 1.3 + look.z);
          vColor = mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.88, 0.7), look.y) * twinkle * min(1.0, 0.35 + look.x * 0.3);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = look.x * 1.5 * uScale; }`,
      fragmentShader: `varying vec3 vColor; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vColor * smoothstep(0.5, 0.08, d), 1.0); }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
  }
  update(time: number) { this.material.uniforms.uTime.value = time; }
}
