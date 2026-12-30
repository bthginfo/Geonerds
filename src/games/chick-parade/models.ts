import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LIGHT, type Shared } from "./planet";

/**
 * Figures made of sugar paste. One unit is one step of the simulation, y points
 * up and +z is where a figure looks.
 */

const PLUM = "#5b2350";
type Vec = [number, number, number];

// ── Materials ──

const POINT = /* glsl */ `
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif`;

/** Painted Easter eggs. `p` is a place on the egg, `style` one of 4096 looks; larger numbers are gold. */
const EGG_PAINT = /* glsl */ `
  float edge(float d, float soft) { return 1.0 - smoothstep(-soft, soft, d); }
  float zig(float x) { return abs(fract(x) - 0.5) * 2.0; }
  vec3 eggPaint(vec3 p, float style) {
    float y = p.y / 2.9, soft = fwidth(y) * 1.1 + 0.002;
    if (style > 4095.5) {
      float a0 = atan(p.z, p.x) / 6.2831853, z0 = zig(a0 * 9.0);
      vec3 gold = mix(vec3(0.95, 0.55, 0.06), vec3(1.0, 0.8, 0.22), y);
      gold = mix(gold, vec3(1.0, 0.94, 0.62), edge(abs(y - 0.5 - (z0 - 0.5) * 0.12) - 0.045, soft));
      return mix(gold, vec3(1.0, 0.94, 0.62), edge(abs(abs(y - 0.5) - 0.2) - 0.018, soft));
    }
    float look = mod(style, 6.0), set = mod(floor(style / 6.0), 8.0), turn = floor(style / 48.0) / 86.0;
    vec3 a, b, c;
    if (set < 0.5) { a = vec3(1.0, 0.11, 0.27); b = vec3(1.0); c = vec3(1.0, 0.64, 0.05); }
    else if (set < 1.5) { a = vec3(0.015, 0.47, 0.58); b = vec3(1.0); c = vec3(1.0, 0.35, 0.02); }
    else if (set < 2.5) { a = vec3(0.25, 0.1, 0.92); b = vec3(1.0, 0.45, 0.64); c = vec3(1.0, 0.89, 0.17); }
    else if (set < 3.5) { a = vec3(0.2, 0.55, 0.05); b = vec3(1.0); c = vec3(1.0, 0.09, 0.09); }
    else if (set < 4.5) { a = vec3(1.0, 0.27, 0.05); b = vec3(1.0, 0.9, 0.68); c = vec3(0.05, 0.2, 1.0); }
    else if (set < 5.5) { a = vec3(0.05, 0.27, 0.97); b = vec3(1.0); c = vec3(1.0, 0.28, 0.41); }
    else if (set < 6.5) { a = vec3(0.87, 0.06, 0.08); b = vec3(1.0, 0.9, 0.7); c = vec3(0.2, 0.75, 0.48); }
    else { a = vec3(1.0, 0.62, 0.03); b = vec3(0.2, 0.07, 0.7); c = vec3(1.0); }
    float at = atan(p.z, p.x) / 6.2831853 + turn, m = 0.0, k = 0.0;
    if (look < 0.5) {
      m = edge(abs(y - 0.5) - 0.1, soft);
      k = max(edge(abs(abs(y - 0.5) - 0.17) - 0.022, soft), edge(abs(y - 0.5) - 0.028, soft));
    } else if (look < 1.5) {
      float w = y - 0.5 - (zig(at * 8.0) - 0.5) * 0.17;
      m = edge(abs(w) - 0.062, soft);
      k = edge(abs(abs(w) - 0.17) - 0.026, soft);
    } else if (look < 2.5) {
      float row = floor(y * 6.0), wide = 6.28 * 1.05 * sin(3.1416 * clamp((row + 0.5) / 6.0, 0.08, 0.92)), n = max(3.0, floor(wide / 0.62));
      vec2 q = vec2((fract(at * n + mod(row, 2.0) * 0.5) - 0.5) * wide / n, (fract(y * 6.0) - 0.5) * 0.483);
      float dots = edge(length(q) - 0.155, soft * 2.9);
      if (mod(row, 2.0) < 0.5) m = dots; else k = dots;
    } else if (look < 3.5) {
      float w = y * 5.5 + sin(at * 6.2831853 * 5.0) * 0.24;
      m = edge(abs(fract(w) - 0.5) - 0.2, soft * 5.5);
      k = m * step(1.0, mod(floor(w), 2.0));
    } else if (look < 4.5) {
      float w = zig(at * 7.0) + zig(y * 4.0) - 1.0;
      m = edge(-w, soft * 5.0);
      k = edge(abs(y - 0.5) - 0.03, soft) + edge(abs(abs(y - 0.5) - 0.25) - 0.018, soft);
    } else {
      float row = floor(y * 3.0), n = row > 0.5 && row < 1.5 ? 6.0 : 4.0;
      vec2 q = vec2((fract(at * n + row * 0.5) - 0.5) * 6.6 / n * (row > 0.5 && row < 1.5 ? 1.0 : 0.72), (fract(y * 3.0) - 0.5) * 0.967);
      float turned = atan(q.y, q.x);
      m = edge(length(q) - 0.29 - 0.08 * cos(turned * 5.0), soft * 2.9);
      k = edge(length(q) - 0.13, soft * 2.9);
    }
    return mix(mix(a, b, clamp(m, 0.0, 1.0)), c, clamp(k, 0.0, 1.0));
  }`;

/** Smooth, slightly glossy paste. With `eggs` the surface is painted by its instance's style. */
export function pasteMaterial(shared: Shared, options: { eggs?: boolean; gloss?: number } = {}) {
  return new THREE.ShaderMaterial({
    vertexColors: !options.eggs, side: options.eggs ? THREE.DoubleSide : THREE.FrontSide, defines: options.eggs ? { EGGS: "" } : {},
    uniforms: { uSun: shared.uSun, uGloss: { value: options.gloss ?? 0.3 } },
    vertexShader: `varying vec3 vPoint, vN, vTint, vLocal; varying float vStyle;
      #ifdef EGGS
        attribute float aStyle;
      #endif
      void main() { ${POINT}
        vec4 world = m * vec4(position, 1.0);
        vPoint = world.xyz; vN = mat3(m) * normal; vLocal = position; vTint = vec3(1.0); vStyle = 0.0;
        #ifdef EGGS
          vStyle = aStyle;
        #endif
        #ifdef USE_COLOR
          vTint = color;
        #endif
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `${LIGHT} ${options.eggs ? EGG_PAINT : ""} uniform float uGloss; varying vec3 vPoint, vN, vTint, vLocal; varying float vStyle;
      void main() {
        vec3 view = normalize(cameraPosition - vPoint), n = normalize(vN), base = vTint;
        float gloss = uGloss;
        #ifdef EGGS
          base = eggPaint(vLocal, floor(vStyle + 0.5));
          if (vStyle > 4095.5) gloss = 1.1;
          if (!gl_FrontFacing) { n = -n; base = vec3(1.0, 0.93, 0.8); gloss = 0.0; }
        #endif
        gl_FragColor = vec4(lit(base, n, view, gloss), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Dark line around a figure: its hull from behind, a little larger. Parts marked with `plain` get none. */
export function outlineMaterial(width = 0.11) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uTone: { value: new THREE.Color(PLUM) }, uWidth: { value: width } },
    vertexShader: `attribute float aPlain; uniform float uWidth; void main() { ${POINT}
      vec4 world = m * vec4(position, 1.0);
      world.xyz += normalize(mat3(m) * normal) * uWidth * (1.0 - aPlain) * length(m[0].xyz);
      gl_Position = projectionMatrix * viewMatrix * world; }`,
    fragmentShader: "uniform vec3 uTone; void main() { gl_FragColor = vec4(uTone, 1.0);\n#include <colorspace_fragment>\n}",
  });
}

// ── Building blocks ──

function tinted(geometry: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  geometry.deleteAttribute("uv");
  const c = new THREE.Color(color), count = geometry.getAttribute("position").count, data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set([c.r, c.g, c.b], i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(data, 3));
  geometry.setAttribute("aPlain", new THREE.BufferAttribute(new Float32Array(count), 1));
  return geometry;
}
/** Eyes and cheeks: a line around each of them would look like whiskers. */
const plain = (...parts: THREE.BufferGeometry[]) => parts.map((part) => { (part.getAttribute("aPlain").array as Float32Array).fill(1); return part; });
function join(...parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}
const ball = (r: Vec | number, at: Vec, color: string, detail = 14) => {
  const [x, y, z] = typeof r === "number" ? [r, r, r] : r;
  return tinted(new THREE.SphereGeometry(1, detail, Math.max(4, Math.round(detail * 0.7))).scale(x, y, z).translate(...at), color);
};
const cone = (r: number, h: number, at: Vec, color: string, options: { top?: number; sides?: number; turn?: Vec } = {}) => {
  const g = new THREE.CylinderGeometry(options.top ?? 0.001, r, h, options.sides ?? 12);
  if (options.turn) g.rotateX(options.turn[0]).rotateY(options.turn[1]).rotateZ(options.turn[2]);
  return tinted(g.translate(...at), color);
};
const box = (size: Vec, at: Vec, color: string, turn: Vec = [0, 0, 0]) => tinted(new THREE.BoxGeometry(...size).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at), color);

// ── The bunny ──

const FUR = "#c9834a", CREAM = "#ffeacb", INK = "#2f1430", PINK = "#ff8fa8", VIOLET = "#7b3ff2";

const bunnyBody = () => join(
  ball([1.06, 1.24, 0.98], [0, 1.5, 0], FUR, 18), ball([0.76, 0.95, 0.5], [0, 1.4, 0.56], CREAM, 14),
  ball([1.06, 0.98, 0.98], [0, 3.3, 0.2], FUR, 18), ball([0.42, 0.34, 0.36], [-0.32, 3.0, 0.95], CREAM), ball([0.42, 0.34, 0.36], [0.32, 3.0, 0.95], CREAM),
  box([0.2, 0.24, 0.08], [0, 2.72, 1.12], "#ffffff"),
  ...plain(
    ball([0.18, 0.13, 0.13], [0, 3.24, 1.24], PINK, 10), ball([0.17, 0.26, 0.13], [-0.44, 3.52, 0.98], INK, 10), ball([0.17, 0.26, 0.13], [0.44, 3.52, 0.98], INK, 10),
    ball(0.075, [-0.38, 3.64, 1.1], "#ffffff", 8), ball(0.075, [0.5, 3.64, 1.1], "#ffffff", 8),
    ball([0.24, 0.13, 0.1], [-0.78, 3.12, 0.78], "#ff9d8a", 8), ball([0.24, 0.13, 0.1], [0.78, 3.12, 0.78], "#ff9d8a", 8),
  ),
  ball(0.46, [0, 1.0, -1.02], "#fff8ec", 12),
  ball([0.25, 0.56, 0.27], [-1.02, 1.85, 0.34], FUR, 10), ball([0.25, 0.56, 0.27], [1.02, 1.85, 0.34], FUR, 10),
  // Scarf.
  tinted(new THREE.TorusGeometry(0.72, 0.24, 10, 20).rotateX(Math.PI / 2).scale(1.05, 1, 1).translate(0, 2.5, 0.12), VIOLET), ball([0.24, 0.26, 0.2], [0.5, 2.42, 0.78], VIOLET, 10),
  // Basket with eggs on the back.
  cone(0.62, 0.95, [0, 2.0, -1.24], "#a8692c", { top: 0.8, sides: 14 }), tinted(new THREE.TorusGeometry(0.8, 0.1, 8, 18).rotateX(Math.PI / 2).translate(0, 2.48, -1.24), "#d99a4f"), tinted(new THREE.TorusGeometry(0.71, 0.07, 6, 18).rotateX(Math.PI / 2).translate(0, 2.02, -1.24), "#d99a4f"),
  ball([0.32, 0.42, 0.32], [-0.33, 2.62, -1.12], "#ff5d8f", 10), ball([0.32, 0.42, 0.32], [0.32, 2.62, -1.05], "#2fb9d6", 10), ball([0.32, 0.42, 0.32], [0.02, 2.64, -1.6], "#ffd23f", 10),
);
const bunnyEar = () => join(ball([0.36, 1.28, 0.2], [0, 1.12, 0], FUR, 14), ball([0.2, 0.95, 0.12], [0, 1.1, 0.12], PINK, 12));
const bunnyFeet = () => join(ball([0.36, 0.24, 0.66], [-0.5, 0.24, 0.42], "#b8743f", 12), ball([0.36, 0.24, 0.66], [0.5, 0.24, 0.42], "#b8743f", 12));
const bunnyScarf = () => join(box([0.36, 0.95, 0.12], [0, -0.46, 0], VIOLET), box([0.37, 0.16, 0.13], [0, -0.68, 0], "#ffd23f"));

// ── Chicks ──

const YELLOW = "#ffd23a", ORANGE = "#ff8a1f";
export const chickGeometry = () => join(
  ball([1.0, 0.95, 0.98], [0, 1.0, 0], YELLOW, 16), ball(0.78, [0, 2.08, 0.18], YELLOW, 16),
  cone(0.23, 0.46, [0, 2.0, 1.02], ORANGE, { sides: 8, turn: [Math.PI / 2, 0, 0] }),
  ...plain(
    ball([0.12, 0.17, 0.1], [-0.33, 2.22, 0.8], INK, 8), ball([0.12, 0.17, 0.1], [0.33, 2.22, 0.8], INK, 8), ball(0.05, [-0.29, 2.3, 0.89], "#ffffff", 6), ball(0.05, [0.37, 2.3, 0.89], "#ffffff", 6),
    ball([0.17, 0.09, 0.08], [-0.55, 1.98, 0.72], "#ff9d6b", 6), ball([0.17, 0.09, 0.08], [0.55, 1.98, 0.72], "#ff9d6b", 6),
  ),
  ball([0.26, 0.5, 0.52], [-0.95, 1.08, -0.06], "#ffbe1f", 10), ball([0.26, 0.5, 0.52], [0.95, 1.08, -0.06], "#ffbe1f", 10),
  ball([0.24, 0.12, 0.36], [-0.36, 0.12, 0.3], ORANGE, 8), ball([0.24, 0.12, 0.36], [0.36, 0.12, 0.3], ORANGE, 8), ball([0.4, 0.3, 0.42], [0, 1.2, -0.96], "#ffbe1f", 8),
);

// ── Eggs ──

export const EGG_HEIGHT = 2.9;
const EGG_WIDTH = 1.14;
/** Outline of an egg from the bottom (0) to the tip (π). */
const eggAt = (t: number) => new THREE.Vector2(EGG_WIDTH * Math.sin(t) * (1 + 0.17 * Math.cos(t)), (EGG_HEIGHT / 2) * (1 - Math.cos(t)));
export const eggGeometry = () => { const g = new THREE.LatheGeometry(Array.from({ length: 16 }, (_, i) => { const p = eggAt((i / 15) * Math.PI); return new THREE.Vector2(Math.max(0.0001, p.x), p.y); }), 22); g.deleteAttribute("uv"); return g; };
/** Half an eggshell with a broken rim: the tip as a hat, the bottom as a boat. */
export function shellGeometry(half: "tip" | "bottom") {
  const cut = 1.72, sides = 20, tip = half === "tip", points = Array.from({ length: 10 }, (_, i) => { const p = eggAt(tip ? cut + ((Math.PI - cut) * i) / 9 : (cut * i) / 9); return new THREE.Vector2(Math.max(0.0001, p.x), p.y); });
  const g = new THREE.LatheGeometry(points, sides), position = g.getAttribute("position"), rim = tip ? 0 : 9;
  for (let i = 0; i <= sides; i++) { const at = i * 10 + rim, up = i % 2 ? 0.2 : -0.2, p = eggAt(cut + up * 0.55), k = p.x / Math.max(0.001, Math.hypot(position.getX(at), position.getZ(at))); position.setXYZ(at, position.getX(at) * k, p.y, position.getZ(at) * k); }
  g.deleteAttribute("uv");
  return g;
}
export function nestGeometry() {
  const straw = ["#d8a650", "#c08a36", "#e6bd6b", "#b67f2f"], parts = [tinted(new THREE.TorusGeometry(1.12, 0.4, 7, 18).rotateX(Math.PI / 2).scale(1, 0.85, 1).translate(0, 0.24, 0), "#c9963f")];
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 1.12 + ((i * 7) % 5) * 0.07; parts.push(box([1.05, 0.1, 0.1], [Math.cos(a) * r, 0.36 + ((i * 3) % 4) * 0.08, Math.sin(a) * r], straw[i % 4], [0.25 * ((i % 3) - 1), -a + 1.3, 0.2 * ((i % 4) - 1.5)])); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; parts.push(ball([0.34, 0.09, 0.17], [Math.cos(a) * 1.62, 0.16, Math.sin(a) * 1.62], i % 2 ? "#4fb04a" : "#76c94f", 6)); }
  return join(...parts);
}

// ── Fox ──

const RUST = "#f26a1f", SOCK = "#4a2033";
const foxBody = () => join(
  ball([0.74, 0.74, 1.35], [0, 1.45, 0], RUST, 16), ball([0.55, 0.6, 0.7], [0, 1.25, 0.72], CREAM, 12), ball([0.86, 0.74, 0.76], [0, 2.5, 1.3], RUST, 16),
  ball([0.5, 0.42, 0.42], [-0.4, 2.26, 1.62], CREAM, 10), ball([0.5, 0.42, 0.42], [0.4, 2.26, 1.62], CREAM, 10), cone(0.36, 0.95, [0, 2.24, 2.22], CREAM, { top: 0.12, sides: 10, turn: [Math.PI / 2, 0, 0] }), ball([0.17, 0.14, 0.14], [0, 2.3, 2.7], INK, 8),
  cone(0.38, 0.95, [-0.52, 3.32, 1.1], RUST, { sides: 8, turn: [-0.1, 0, 0.2] }), cone(0.38, 0.95, [0.52, 3.32, 1.1], RUST, { sides: 8, turn: [-0.1, 0, -0.2] }), cone(0.2, 0.5, [-0.6, 3.6, 1.1], SOCK, { sides: 8, turn: [-0.1, 0, 0.2] }), cone(0.2, 0.5, [0.6, 3.6, 1.1], SOCK, { sides: 8, turn: [-0.1, 0, -0.2] }),
  ...plain(ball([0.12, 0.19, 0.1], [-0.36, 2.68, 1.92], INK, 8), ball([0.12, 0.19, 0.1], [0.36, 2.68, 1.92], INK, 8), ball(0.05, [-0.32, 2.76, 2.0], "#ffffff", 6), ball(0.05, [0.4, 2.76, 2.0], "#ffffff", 6)),
  ...([[-0.42, 0.85], [0.42, 0.85], [-0.42, -0.85], [0.42, -0.85]] as const).map(([x, z]) => cone(0.24, 1.0, [x, 0.5, z], SOCK, { top: 0.2, sides: 8 })),
);
const foxTail = () => join(ball([0.52, 0.52, 1.15], [0, 0.35, -1.0], RUST, 14), ball([0.4, 0.4, 0.6], [0, 0.5, -1.75], CREAM, 12));

export const carrotGeometry = () => join(cone(0.55, 1.9, [0, 1.35, 0], "#ff7a1a", { sides: 12, turn: [Math.PI, 0, 0] }), ...[0, 2.1, 4.2].map((a) => ball([0.15, 0.62, 0.15], [Math.cos(a) * 0.24, 2.7, Math.sin(a) * 0.24], "#3fae49", 8)), ball([0.14, 0.72, 0.14], [0, 2.8, 0], "#66c957", 8));

// ── What grows where ──

const leaf = (a: number, far: number, y: number, color: string) => tinted(new THREE.SphereGeometry(1, 6, 4).scale(0.92, 0.1, 0.3).translate(0.85, 0, 0).rotateZ(-0.42).rotateY(a).translate(Math.cos(a) * far * 0.05, y, 0), color);
export const PLANTS = {
  palm: () => join(cone(0.2, 2.5, [0.1, 1.2, 0], "#a8713a", { top: 0.13, sides: 7, turn: [0, 0, -0.08] }), ...Array.from({ length: 7 }, (_, i) => leaf(i * 0.9, 1, 2.5, i % 2 ? "#2f9e4f" : "#49b85a").translate(0.2, 0, 0)), ball(0.16, [0.36, 2.28, 0.12], "#7a4a20", 6), ball(0.16, [0.06, 2.28, 0.18], "#7a4a20", 6)),
  fir: () => join(cone(0.17, 0.6, [0, 0.3, 0], "#7d4b28", { top: 0.15, sides: 6 }), cone(1.0, 1.15, [0, 1.0, 0], "#23875a", { sides: 9 }), cone(0.78, 1.05, [0, 1.65, 0], "#2c9a66", { sides: 9 }), cone(0.52, 0.95, [0, 2.3, 0], "#39ad74", { sides: 9 })),
  tree: () => join(cone(0.2, 1.0, [0, 0.5, 0], "#8a5530", { top: 0.15, sides: 6 }), ball([0.95, 0.88, 0.95], [0, 1.65, 0], "#52b14e", 7), ball(0.55, [0.55, 1.35, 0.35], "#6cc45a", 7), ball(0.5, [-0.45, 2.1, 0.2], "#6cc45a", 7)),
  blossom: () => join(cone(0.2, 1.0, [0, 0.5, 0], "#7a4636", { top: 0.15, sides: 6 }), ball([0.95, 0.82, 0.95], [0, 1.6, 0], "#ff8db5", 7), ball(0.56, [0.58, 1.35, 0.35], "#ffb3cd", 7), ball(0.5, [-0.45, 2.05, 0.2], "#ffc7da", 7)),
  autumn: () => join(cone(0.2, 1.0, [0, 0.5, 0], "#7a4a30", { top: 0.15, sides: 6 }), ball([0.95, 0.88, 0.95], [0, 1.65, 0], "#ee7b30", 7), ball(0.55, [0.55, 1.35, 0.35], "#f6a13a", 7), ball(0.5, [-0.45, 2.1, 0.2], "#d9502e", 7)),
  acacia: () => join(cone(0.17, 1.5, [0, 0.75, 0], "#8a5a34", { top: 0.12, sides: 6 }), cone(0.09, 0.8, [0.32, 1.35, 0], "#8a5a34", { top: 0.08, sides: 5, turn: [0, 0, -0.8] }), ball([1.25, 0.3, 1.1], [0, 1.72, 0], "#7da83c", 7), ball([0.8, 0.24, 0.7], [0.6, 2.0, 0.1], "#93bd4a", 7)),
  cactus: () => join(ball([0.34, 1.25, 0.34], [0, 1.15, 0], "#3f9d63", 7), ball([0.42, 0.18, 0.2], [0.5, 1.05, 0], "#3f9d63", 7), ball([0.2, 0.55, 0.2], [0.82, 1.45, 0], "#3f9d63", 7), ball([0.36, 0.16, 0.18], [-0.44, 1.4, 0], "#3f9d63", 7), ball([0.18, 0.42, 0.18], [-0.72, 1.72, 0], "#3f9d63", 7), ball(0.17, [0, 2.42, 0], "#ff6f9c", 6)),
  tulips: () => join(...([[0, 0, "#ff4f6d", 1.15], [0.62, 0.28, "#ffd23f", 0.95], [-0.55, 0.34, "#b45cff", 0.9], [0.18, -0.55, "#ff8f3f", 0.85]] as const).flatMap(([x, z, color, h]) => [cone(0.06, h, [x, h / 2, z], "#3f9d4d", { top: 0.06, sides: 5 }), ball([0.23, 0.32, 0.23], [x, h + 0.18, z], color, 8)])),
  peak: () => join(cone(1.7, 2.5, [0, 1.25, 0], "#a58fb8", { sides: 7 }), cone(0.78, 1.15, [0, 1.95, 0], "#ffffff", { sides: 7 }), cone(1.1, 1.5, [1.25, 0.75, 0.35], "#9580ab", { sides: 6 }), cone(0.42, 0.58, [1.25, 1.22, 0.35], "#ffffff", { sides: 6 })),
};
export type Plant = keyof typeof PLANTS;

// ── Landmarks ──

const gable = (w: number, h: number, at: Vec, color: string) => tinted(new THREE.CylinderGeometry(0.001, w * 0.707, h, 4).rotateY(Math.PI / 4).translate(...at), color);
export const LANDMARKS: { lat: number; lng: number; size: number; build: () => THREE.BufferGeometry }[] = [
  // Eiffel Tower
  { lat: 48.6, lng: 2.4, size: 1.15, build: () => join(...([[0.95, 0.62, 1.0, 0.5], [0.52, 0.34, 1.1, 1.55], [0.3, 0.12, 1.5, 2.85]] as const).map(([a, b, h, y]) => tinted(new THREE.CylinderGeometry(b, a, h, 4).rotateY(Math.PI / 4).translate(0, y, 0), "#a9713f")), box([1.1, 0.14, 1.1], [0, 1.0, 0], "#c98f57"), box([0.66, 0.12, 0.66], [0, 2.1, 0], "#c98f57"), cone(0.06, 0.6, [0, 3.85, 0], "#c98f57", { sides: 5 })) },
  // Big Ben
  { lat: 52.3, lng: -0.9, size: 0.95, build: () => join(box([0.8, 2.6, 0.8], [0, 1.3, 0], "#d9a95c"), box([0.95, 0.85, 0.95], [0, 2.75, 0], "#e6bd77"), ball([0.3, 0.3, 0.08], [0, 2.75, 0.48], "#fffbe8", 10), gable(1.0, 1.1, [0, 3.7, 0], "#4c6b8f")) },
  // Pyramids
  { lat: 28.6, lng: 29.4, size: 1.2, build: () => join(gable(2.6, 1.7, [0, 0.85, 0], "#f0c164"), gable(1.8, 1.2, [1.7, 0.6, 0.9], "#e3b052"), gable(1.1, 0.75, [2.6, 0.37, 1.7], "#f0c164")) },
  // Taj Mahal
  { lat: 26.6, lng: 78.3, size: 1.0, build: () => join(box([2.0, 1.1, 1.5], [0, 0.75, 0], "#fffaf0"), box([2.9, 0.2, 2.3], [0, 0.1, 0], "#f3e6d4"), ball([0.62, 0.72, 0.62], [0, 1.75, 0], "#ffffff", 12), cone(0.07, 0.5, [0, 2.6, 0], "#ffd23f", { sides: 5 }), box([0.5, 0.75, 0.1], [0, 0.65, 0.76], "#9fb7d9"), ...([[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]] as const).flatMap(([x, z]) => [cone(0.13, 1.9, [x, 0.95, z], "#fffaf0", { top: 0.1, sides: 7 }), ball(0.17, [x, 1.98, z], "#ffffff", 7)])) },
  // Torii
  { lat: 35.4, lng: 138.4, size: 0.95, build: () => join(cone(0.17, 2.2, [-0.85, 1.1, 0], "#ef3b2d", { top: 0.15, sides: 8 }), cone(0.17, 2.2, [0.85, 1.1, 0], "#ef3b2d", { top: 0.15, sides: 8 }), box([2.7, 0.26, 0.36], [0, 2.3, 0], "#ef3b2d"), box([2.95, 0.12, 0.42], [0, 2.48, 0], "#3a2030"), box([2.2, 0.2, 0.22], [0, 1.72, 0], "#ef3b2d")) },
  // Sydney Opera House
  { lat: -33.4, lng: 149.6, size: 1.0, build: () => join(box([3.0, 0.4, 1.4], [0, 0.2, 0], "#e2b58e"), ...([[-0.95, 1.05, 0.34], [-0.35, 1.45, 0.4], [0.35, 1.2, 0.3], [1.05, 0.85, -0.42]] as const).map(([x, h, turn]) => tinted(new THREE.CylinderGeometry(0.001, 0.62, h * 1.25, 3).rotateY(Math.PI / 6).scale(1, 1, 0.85).rotateZ(turn).translate(x, 0.4 + h * 0.55, 0), "#ffffff"))) },
  // Uluru
  { lat: -25.3, lng: 131, size: 1.25, build: () => join(ball([1.7, 0.72, 0.95], [0, 0.2, 0], "#d9572e", 10), ball([1.1, 0.6, 0.8], [0.7, 0.2, 0.1], "#c74a25", 9)) },
  // Christ the Redeemer
  { lat: -21.4, lng: -43.8, size: 1.1, build: () => join(ball([1.25, 1.0, 1.1], [0, 0.1, 0], "#4fae5a", 10), box([0.5, 0.35, 0.5], [0, 1.2, 0], "#cfc6bd"), cone(0.34, 1.5, [0, 2.05, 0], "#f4efe6", { top: 0.22, sides: 9 }), box([2.0, 0.24, 0.24], [0, 2.45, 0], "#f4efe6"), ball([0.22, 0.27, 0.22], [0, 2.98, 0], "#f4efe6", 8)) },
  // Statue of Liberty
  { lat: 41.9, lng: -74.6, size: 1.0, build: () => join(box([1.0, 0.9, 1.0], [0, 0.45, 0], "#d6b48a"), cone(0.44, 1.7, [0, 1.75, 0], "#58b7a0", { top: 0.24, sides: 9 }), ball([0.23, 0.28, 0.23], [0, 2.82, 0], "#58b7a0", 8), cone(0.36, 0.22, [0, 3.05, 0], "#6fcbb3", { top: 0.2, sides: 7 }), box([0.17, 1.1, 0.17], [0.42, 2.95, 0], "#58b7a0", [0, 0, -0.25]), ball([0.15, 0.25, 0.15], [0.57, 3.65, 0], "#ffc531", 7)) },
  // Windmill
  { lat: 52.5, lng: 5.7, size: 0.72, build: () => join(cone(0.72, 2.0, [0, 1.0, 0], "#e9d3ad", { top: 0.48, sides: 8 }), cone(0.6, 0.55, [0, 2.25, 0], "#a3472f", { sides: 8 }), ...[0.4, 1.97, 3.54, 5.11].map((a) => tinted(new THREE.BoxGeometry(0.3, 1.35, 0.06).translate(0.1, 0.72, 0).rotateZ(a).translate(0, 2.15, 0.62), "#ffffff"))) },
  // Colosseum
  { lat: 42.4, lng: 12.9, size: 0.72, build: () => join(tinted(new THREE.CylinderGeometry(1.15, 1.2, 1.0, 16, 1, true).scale(1.2, 1, 1).translate(0, 0.5, 0), "#e3bd86"), tinted(new THREE.TorusGeometry(1.13, 0.14, 6, 18).rotateX(Math.PI / 2).scale(1.2, 1, 1).translate(0, 1.02, 0), "#f0d2a2"), tinted(new THREE.TorusGeometry(1.17, 0.07, 5, 18).rotateX(Math.PI / 2).scale(1.2, 1, 1).translate(0, 0.52, 0), "#b98a58"), tinted(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 16).scale(1.2, 1, 1).translate(0, 0.12, 0), "#c79a63")) },
  // Kremlin towers
  { lat: 56.6, lng: 38.4, size: 1.0, build: () => join(...([[0, 0, 1.6, 0.5, "#2f9e6e"], [-0.85, 0.3, 1.1, 0.38, "#f0b429"], [0.85, 0.3, 1.2, 0.38, "#3f7fe0"], [0.1, -0.8, 1.2, 0.36, "#e0453a"]] as const).flatMap(([x, z, h, r, color]) => [cone(r * 0.82, h, [x, h / 2, z], "#d9534a", { top: r * 0.72, sides: 8 }), ball([r, r * 0.95, r], [x, h + r * 0.55, z], color, 10), cone(r * 0.36, r * 1.1, [x, h + r * 1.7, z], color, { sides: 7 })])) },
  // Kilimanjaro
  { lat: -3.4, lng: 37.6, size: 1.05, build: () => join(cone(1.9, 1.7, [0, 0.85, 0], "#8d6f86", { top: 0.55, sides: 9 }), cone(0.86, 0.62, [0, 1.52, 0], "#ffffff", { top: 0.5, sides: 9 })) },
  // Great Wall
  { lat: 40.8, lng: 114.6, size: 1.1, build: () => join(...[-2.1, -1.05, 0, 1.05, 2.1].map((x, i) => box([1.15, 0.6, 0.34], [x, 0.3 + (i % 2) * 0.12, Math.sin(i * 1.3) * 0.3], "#c9b391", [0, i % 2 ? 0.35 : -0.35, 0])), ...[-1.6, 0, 1.6].map((x) => box([0.6, 1.1, 0.6], [x, 0.55, 0.05], "#b89c74"))) },
];

/** A stone head from Easter Island, dressed up for the day. */
export const moaiGeometry = () => join(
  ball([0.78, 0.6, 0.62], [0, 0.35, -0.05], "#8f86a0", 10), tinted(new THREE.CylinderGeometry(0.58, 0.74, 2.5, 10).scale(1, 1, 0.82).translate(0, 1.75, 0), "#a199b3"), ball([0.62, 0.42, 0.52], [0, 2.98, -0.02], "#a199b3", 10),
  box([1.12, 0.26, 0.3], [0, 2.62, 0.42], "#8f86a0"), tinted(new THREE.CylinderGeometry(0.13, 0.26, 1.05, 6).rotateX(-0.16).translate(0, 2.05, 0.58), "#aca4be"), box([0.62, 0.15, 0.2], [0, 1.36, 0.54], "#7c738f"), box([0.8, 0.32, 0.22], [0, 1.02, 0.46], "#a199b3"),
  box([0.22, 0.12, 0.06], [-0.3, 2.42, 0.52], "#4d4460"), box([0.22, 0.12, 0.06], [0.3, 2.42, 0.52], "#4d4460"), box([0.16, 0.95, 0.4], [-0.66, 2.0, 0], "#8f86a0"), box([0.16, 0.95, 0.4], [0.66, 2.0, 0], "#8f86a0"),
  // Bunny ears on a hair band.
  tinted(new THREE.TorusGeometry(0.62, 0.07, 6, 16, Math.PI).scale(1, 1, 1).translate(0, 2.95, 0), "#ff5d8f"),
  tinted(new THREE.SphereGeometry(1, 10, 8).scale(0.24, 0.82, 0.13).translate(0, 0.8, 0).rotateZ(0.2).translate(-0.3, 3.4, 0), "#ffffff"), tinted(new THREE.SphereGeometry(1, 10, 8).scale(0.13, 0.6, 0.1).translate(0, 0.8, 0.06).rotateZ(0.2).translate(-0.3, 3.4, 0), "#ff9dbb"),
  tinted(new THREE.SphereGeometry(1, 10, 8).scale(0.24, 0.82, 0.13).translate(0, 0.8, 0).rotateZ(-0.2).translate(0.3, 3.4, 0), "#ffffff"), tinted(new THREE.SphereGeometry(1, 10, 8).scale(0.13, 0.6, 0.1).translate(0, 0.8, 0.06).rotateZ(-0.2).translate(0.3, 3.4, 0), "#ff9dbb"),
);

// ── Figures ──

export interface Paints { paste: THREE.Material; line: THREE.Material; egg: THREE.Material; thin: THREE.Material }
export const makePaints = (shared: Shared): Paints => ({ paste: pasteMaterial(shared), line: outlineMaterial(), egg: pasteMaterial(shared, { eggs: true, gloss: 0.6 }), thin: outlineMaterial(0.07) });

/** A mesh with its dark line. */
export function figure(geometry: THREE.BufferGeometry, paints: Paints, options: { egg?: boolean; thin?: boolean } = {}): THREE.Group {
  const group = new THREE.Group();
  for (const material of [options.egg ? paints.egg : paints.paste, options.thin ? paints.thin : paints.line]) { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; group.add(mesh); }
  return group;
}

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Many copies of one figure in two draw calls. */
export class Crowd {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh;
  private readonly styles: THREE.InstancedBufferAttribute | null = null;
  constructor(geometry: THREE.BufferGeometry, paints: Paints, readonly capacity: number, options: { egg?: boolean; thin?: boolean } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, options.egg ? paints.egg : paints.paste, capacity);
    const line = new THREE.InstancedMesh(geometry, options.thin ? paints.thin : paints.line, capacity);
    line.instanceMatrix = this.mesh.instanceMatrix;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (options.egg) geometry.setAttribute("aStyle", this.styles = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
    for (const mesh of [this.mesh, line]) { mesh.frustumCulled = false; this.group.add(mesh); }
    for (let i = 0; i < capacity; i++) this.mesh.setMatrixAt(i, NOWHERE);
  }
  set(index: number, matrix: THREE.Matrix4 | null) { this.mesh.setMatrixAt(index, matrix ?? NOWHERE); this.mesh.instanceMatrix.needsUpdate = true; }
  style(index: number, value: number) { if (this.styles && this.styles.getX(index) !== value) { this.styles.setX(index, value); this.styles.needsUpdate = true; } }
}

/** The hero: hops on land and sails in half an eggshell at sea. */
export class Bunny {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly ears: THREE.Group[];
  private readonly scarf: THREE.Group;
  private readonly feet: THREE.Group;
  private readonly boat: THREE.Group;
  private flop = 0;
  private flopSpeed = 0;
  private sail = 0;
  constructor(paints: Paints) {
    const ear = bunnyEar(), boat = shellGeometry("bottom");
    boat.setAttribute("aStyle", new THREE.BufferAttribute(new Float32Array(boat.getAttribute("position").count).fill(49), 1));
    this.ears = [-1, 1].map((side) => { const g = figure(ear, paints); g.position.set(side * 0.44, 4.0, 0.02); return g; });
    this.scarf = figure(bunnyScarf(), paints);
    this.scarf.position.set(0.58, 2.36, 0.78);
    this.feet = figure(bunnyFeet(), paints);
    this.boat = figure(boat, paints, { egg: true });
    this.body.add(figure(bunnyBody(), paints), ...this.ears, this.scarf);
    this.group.add(this.body, this.feet, this.boat);
  }
  /** @param hop 0–1 through the current hop @param pace 0–1 */
  pose(dt: number, time: number, hop: number, pace: number, afloat: boolean) {
    this.sail += ((afloat ? 1 : 0) - this.sail) * (1 - Math.exp(-14 * dt));
    const air = Math.sin(hop * Math.PI) * pace * (1 - this.sail), rest = 1 - pace, breath = Math.sin(time * 2.6) * 0.02 * rest, swing = Math.sin(time * 3.2);
    const squash = 1 + air * 0.1 - (pace > 0.05 ? (1 - Math.sin(hop * Math.PI)) * 0.13 * pace * (1 - this.sail) : 0) + breath;
    this.body.position.y = air * 1.15 + this.sail * (0.42 + swing * 0.12);
    this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    this.body.rotation.x = (Math.cos(hop * Math.PI) * -0.2 * pace + 0.1 * pace) * (1 - this.sail) + this.sail * 0.06 * swing;
    this.body.rotation.z = this.sail * Math.sin(time * 2.1) * 0.06;
    this.feet.position.y = air * 1.0;
    this.feet.rotation.x = air * 0.7;
    this.feet.visible = this.sail < 0.5;
    this.boat.visible = this.sail > 0.03;
    this.boat.scale.setScalar(1.55 * this.sail);
    this.boat.position.y = -0.75 + swing * 0.12;
    this.boat.rotation.z = Math.sin(time * 2.1) * 0.06;
    // Ears lag behind like springs.
    const pull = -pace * 0.75 - Math.cos(hop * Math.PI) * 0.35 * pace * (1 - this.sail);
    this.flopSpeed += ((pull - this.flop) * 150 - this.flopSpeed * 13) * dt;
    this.flop += this.flopSpeed * dt;
    this.ears[0].rotation.set(this.flop, 0, 0.16 + Math.max(0, Math.sin(time * 0.9)) ** 24 * 0.3 * rest);
    this.ears[1].rotation.set(this.flop * 1.1, 0, -0.2 - rest * 0.12);
    this.scarf.rotation.set(-0.35 - pace * 0.7 + Math.sin(time * 9) * 0.12 * pace, 0, 0.35 + Math.sin(time * 7) * 0.15 * pace);
  }
}

export class FoxModel {
  readonly group = new THREE.Group();
  private readonly body: THREE.Group;
  private readonly tail: THREE.Group;
  constructor(paints: Paints) {
    this.body = figure(foxBody(), paints);
    this.tail = figure(foxTail(), paints);
    this.tail.position.set(0, 1.5, -1.0);
    this.body.add(this.tail);
    this.group.add(this.body);
  }
  pose(time: number, running: boolean) {
    this.body.position.y = running ? Math.abs(Math.sin(time * 13)) * 0.45 : 0;
    this.body.rotation.x = running ? Math.sin(time * 13) * 0.12 : 0;
    this.tail.rotation.set(running ? 0.1 : 0.7, Math.sin(time * (running ? 13 : 4)) * 0.35, 0);
  }
}

// ── Flat things on the ground ──

/** Soft shadows on land and rings on the water, all in one draw call. */
export class Spots {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly look: THREE.InstancedBufferAttribute;
  constructor(shared: Shared, readonly capacity: number) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    geometry.setAttribute("aLook", this.look = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2));
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { uTime: shared.uTime },
      vertexShader: "attribute vec2 aLook; varying vec2 vUv, vLook; void main() { vUv = uv * 2.0 - 1.0; vLook = aLook; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float uTime; varying vec2 vUv, vLook;
        void main() {
          float d = length(vUv);
          vec4 shade = vec4(0.13, 0.03, 0.2, smoothstep(1.0, 0.35, d) * 0.42 * vLook.y);
          float t = fract(uTime * 0.8 + vLook.y * 7.0), ring = smoothstep(0.09, 0.0, abs(d - (0.42 + 0.55 * t))) * (1.0 - t) + smoothstep(0.1, 0.0, abs(d - 0.44)) * 0.8;
          vec4 foam = vec4(1.0, 1.0, 1.0, ring * 0.85);
          gl_FragColor = vLook.x > 0.5 ? foam : shade;
          #include <colorspace_fragment>
        }`,
    }), capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    for (let i = 0; i < capacity; i++) this.mesh.setMatrixAt(i, NOWHERE);
  }
  set(index: number, matrix: THREE.Matrix4 | null, water = false, strength = 1) {
    this.mesh.setMatrixAt(index, matrix ?? NOWHERE);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.look.getX(index) !== +water || this.look.getY(index) !== strength) { this.look.setXY(index, +water, strength); this.look.needsUpdate = true; }
  }
}

/** Confetti, bits of shell and drops of water that fall back to the ground. */
export class Bits {
  readonly mesh: THREE.InstancedMesh;
  private readonly n = 260;
  private readonly items = Array.from({ length: this.n }, () => ({ at: new THREE.Vector3(), way: new THREE.Vector3(), up: new THREE.Vector3(), spin: new THREE.Vector3(), turn: 0, life: 0, span: 1, size: 0, fall: 0, floor: 1 }));
  private next = 0;
  private live = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  constructor(shared: Shared) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.5, -0.4, 0, 0.35, 0.45, 0.12, -0.4, 0.4, -0.12], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uSun: shared.uSun },
      vertexShader: "varying vec3 vTint, vPoint; void main() { vTint = instanceColor; vec4 world = instanceMatrix * vec4(position, 1.0); vPoint = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }",
      fragmentShader: "uniform vec3 uSun; varying vec3 vTint, vPoint; void main() { vec3 n = normalize(cross(dFdx(vPoint), dFdy(vPoint))); gl_FragColor = vec4(vTint * (0.72 + 0.38 * abs(dot(n, uSun))), 1.0);\n#include <colorspace_fragment>\n}",
    }), this.n);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.n; i++) this.mesh.setMatrixAt(i, NOWHERE);
  }
  /** @param step length of one step at this place in world units */
  burst(at: THREE.Vector3, step: number, count: number, colors: readonly string[], options: { up?: number; wide?: number; seconds?: number; size?: number; fall?: number } = {}) {
    const up = at.clone().normalize(), side = new THREE.Vector3(up.z, 0.001, -up.x).normalize(), other = up.clone().cross(side), { up: high = 11, wide = 6, seconds = 1.3, size = 0.62, fall = 22 } = options;
    for (let k = 0; k < count; k++) {
      const item = this.items[this.next], a = Math.random() * 6.283, w = Math.sqrt(Math.random()) * wide;
      item.at.copy(at);
      item.up.copy(up);
      item.way.copy(up).multiplyScalar(high * (0.5 + Math.random() * 0.6)).addScaledVector(side, Math.cos(a) * w).addScaledVector(other, Math.sin(a) * w).multiplyScalar(step);
      item.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      item.turn = Math.random() * 6;
      item.life = item.span = seconds * (0.7 + Math.random() * 0.5);
      item.size = size * step * (0.6 + Math.random() * 0.7);
      item.fall = fall * step;
      item.floor = at.length() - step * 0.4;
      this.mesh.setColorAt(this.next, this.color.set(colors[Math.floor(Math.random() * colors.length)]));
      this.next = (this.next + 1) % this.n;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    let live = 0;
    this.items.forEach((item, i) => {
      if (item.life <= 0) return;
      live++;
      item.life -= dt;
      if (item.life <= 0) { this.mesh.setMatrixAt(i, NOWHERE); return; }
      item.way.addScaledVector(item.up, -item.fall * dt).multiplyScalar(Math.exp(-0.9 * dt));
      item.at.addScaledVector(item.way, dt);
      if (item.at.length() < item.floor) { item.at.setLength(item.floor); item.way.multiplyScalar(0.2); }
      item.turn += dt * 9;
      this.dummy.position.copy(item.at);
      this.dummy.quaternion.setFromAxisAngle(item.spin, item.turn);
      this.dummy.scale.setScalar(item.size * Math.min(1, (item.life / item.span) * 3));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (live || this.live) this.mesh.instanceMatrix.needsUpdate = true;
    this.live = live;
  }
}

/** A little flag on a stick that always faces the camera. */
export class Pennant {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(shared: Shared, seed: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 2).translate(0.5, 0, 0), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uFlag: { value: null }, uSeed: { value: seed }, uSize: { value: new THREE.Vector2(1.9, 1.27) } },
      vertexShader: `uniform float uTime, uSeed; uniform vec2 uSize; varying vec2 vUv; varying float vFold;
        void main() { vUv = uv; vec3 p = position * vec3(uSize, 1.0); float w = sin(uv.x * 5.0 - uTime * 7.0 + uSeed); vFold = cos(uv.x * 5.0 - uTime * 7.0 + uSeed) * uv.x; p.z += w * 0.16 * uv.x; p.y += w * 0.05 * uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uFlag; uniform vec2 uSize; varying vec2 vUv; varying float vFold;
        void main() { vec2 rim = vec2(0.07) / uSize; float edge = step(rim.x, vUv.x) * step(vUv.x, 1.0 - rim.x) * step(rim.y, vUv.y) * step(vUv.y, 1.0 - rim.y);
          vec3 color = mix(vec3(0.1, 0.017, 0.08), texture2D(uFlag, (vUv - rim) / (1.0 - 2.0 * rim)).rgb, edge); gl_FragColor = vec4(color * (1.0 + 0.16 * vFold), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  show(texture: THREE.Texture) { this.mesh.material.uniforms.uFlag.value = texture; }
}
export const stickGeometry = () => join(cone(0.075, 3.6, [0, 1.8, 0], "#fff3df", { top: 0.075, sides: 6 }), ball(0.14, [0, 3.66, 0], "#ffd23f", 7));

/** Where a chick wears its hat, floats in its boat and holds its flag. */
export const HAT = new THREE.Matrix4().makeTranslation(0, 0.86, 0.16).multiply(new THREE.Matrix4().makeRotationX(0.06));
export const BOAT = new THREE.Matrix4().makeTranslation(0, -0.6, 0).multiply(new THREE.Matrix4().makeScale(1.32, 1.05, 1.32));
export const STICK = new THREE.Matrix4().makeTranslation(1.12, 0.5, 0.1).multiply(new THREE.Matrix4().makeRotationZ(-0.12));
/** Middle of the flag's left edge, measured on the stick. */
export const POLE = new THREE.Vector3(0.06, 3.0, 0);
