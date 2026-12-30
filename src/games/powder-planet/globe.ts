import * as THREE from "three";
import { toVec3, type Vec3 } from "@/components/globe/math";
import { breadthOf, middleOf, spanFrom, type Atlas, type Edge, type Line } from "./atlas";
import { GRAINS, MAPPING, NOISE } from "./glsl";
import type { PowderMap } from "./paint";
import { ringPixels } from "./powders";

/**
 * The white globe: plain land, a slightly tinted sea, thin lines. Colour comes from
 * the powder map; a country that was hit is dyed all over on top of that.
 */

const RAD = Math.PI / 180, LAND = 1.0016, LINES = 1.0024, DOTS = 1.003;
/** Longest side of a triangle before it is split, so that wide countries follow the ball. */
const SPLIT = 5.2 * RAD;
/** Rows of the table of countries: dye now, where it spreads from, dye before. */
const ROWS = 3;

// ── Geometry ──

/** Flat equal-area picture of a ring around a middle, for cutting it into triangles. */
function flatten(ring: Line, lat0: number, lng0: number): THREE.Vector2[] {
  const s0 = Math.sin(lat0 * RAD), c0 = Math.cos(lat0 * RAD);
  return ring.map(([lng, lat]) => {
    const l = (lng - lng0) * RAD, s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), k = Math.sqrt(2 / Math.max(1e-6, 1 + s0 * s + c0 * c * Math.cos(l)));
    return new THREE.Vector2(k * c * Math.sin(l), k * (c0 * s - s0 * c * Math.cos(l)));
  });
}

function landGeometry(atlas: Atlas): THREE.BufferGeometry {
  const points: number[] = [], owner: number[] = [];
  let faces: number[] = [];
  for (const piece of atlas.pieces) {
    const lat0 = piece.polar ? -90 : (piece.south + piece.north) / 2, lng0 = piece.polar ? 0 : (piece.west + piece.east) / 2;
    const rings = piece.rings.map((ring) => ring.slice(0, -1)), flat = rings.map((ring) => flatten(ring, lat0, lng0));
    if (flat[0].length < 3) continue;
    const base = points.length / 3, all = flat.flat();
    for (const ring of rings) for (const [lng, lat] of ring) { points.push(...toVec3(lat, lng)); owner.push(piece.owner); }
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat[0], flat.slice(1))) {
      const turn = (all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[c].x - all[a].x) * (all[b].y - all[a].y);
      if (turn >= 0) faces.push(base + a, base + b, base + c); else faces.push(base + a, base + c, base + b);
    }
  }
  const far = (a: number, b: number) => (points[a * 3] - points[b * 3]) ** 2 + (points[a * 3 + 1] - points[b * 3 + 1]) ** 2 + (points[a * 3 + 2] - points[b * 3 + 2]) ** 2 > SPLIT * SPLIT;
  // Neighbours split a common side at the same place, so no gaps open.
  for (let round = 0, changed = true; changed && round < 7; round++) {
    changed = false;
    const middles = new Map<number, number>(), next: number[] = [];
    const middle = (a: number, b: number) => {
      const key = Math.min(a, b) * 2_000_000 + Math.max(a, b), known = middles.get(key);
      if (known !== undefined) return known;
      const x = points[a * 3] + points[b * 3], y = points[a * 3 + 1] + points[b * 3 + 1], z = points[a * 3 + 2] + points[b * 3 + 2], l = Math.hypot(x, y, z), at = points.length / 3;
      points.push(x / l, y / l, z / l);
      owner.push(owner[a]);
      middles.set(key, at);
      return at;
    };
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]], ab = far(a, b), bc = far(b, c), ca = far(c, a);
      if (!ab && !bc && !ca) { next.push(a, b, c); continue; }
      changed = true;
      const x = ab ? middle(a, b) : -1, y = bc ? middle(b, c) : -1, z = ca ? middle(c, a) : -1;
      if (ab && bc && ca) next.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (ab && bc) next.push(x, b, y, a, x, y, a, y, c);
      else if (bc && ca) next.push(y, c, z, b, y, z, b, z, a);
      else if (ca && ab) next.push(z, a, x, c, z, x, c, x, b);
      else if (ab) next.push(a, x, c, x, b, c);
      else if (bc) next.push(b, y, a, y, c, a);
      else next.push(c, z, b, z, a, b);
    }
    faces = next;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.map((v) => v * LAND), 3));
  geometry.setAttribute("aOwner", new THREE.Float32BufferAttribute(owner, 1));
  geometry.setIndex(faces);
  return geometry;
}

/** Lines as flat ribbons that keep their width on the screen. */
function ribbonGeometry(edges: readonly Edge[]): THREE.BufferGeometry {
  const position: number[] = [], side: number[] = [], across: number[] = [], sides: number[] = [], extent: number[] = [], index: number[] = [];
  const v = (p: Line[number]) => new THREE.Vector3(...toVec3(p[1], p[0]));
  for (const { line, owners } of edges) {
    if (line.length < 2) continue;
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (const [lng, lat] of line) { west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat); }
    const wideness = Math.max((east - west) * Math.cos(((south + north) / 2) * RAD), north - south) * RAD;
    const start = position.length / 3, last = line.length - 1, closed = Math.abs(line[0][0] - line[last][0]) < 1e-6 && Math.abs(line[0][1] - line[last][1]) < 1e-6;
    line.forEach((point, i) => {
      const p = v(point), before = i ? v(line[i - 1]) : closed ? v(line[last - 1]) : p, after = i < last ? v(line[i + 1]) : closed ? v(line[1]) : p;
      const into = p.clone().sub(before).normalize(), out = after.clone().sub(p).normalize(), way = into.clone().add(out);
      if (way.lengthSq() < 1e-6) way.copy(out.lengthSq() ? out : into);
      const wide = way.normalize().clone().cross(p).normalize();
      // Wider at corners, so the line keeps its thickness.
      const bend = into.lengthSq() && out.lengthSq() ? Math.min(1.5, 1 / Math.max(0.5, Math.sqrt((1 + into.dot(out)) / 2))) : 1;
      for (const k of [-1, 1]) {
        position.push(p.x * LINES, p.y * LINES, p.z * LINES);
        side.push(wide.x * k * bend, wide.y * k * bend, wide.z * k * bend);
        across.push(k);
        sides.push(...owners);
        extent.push(wideness);
      }
      if (i) { const k = start + i * 2; index.push(k - 2, k, k - 1, k, k + 1, k - 1); }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 3));
  geometry.setAttribute("aAcross", new THREE.Float32BufferAttribute(across, 1));
  geometry.setAttribute("aOwners", new THREE.Float32BufferAttribute(sides, 2));
  geometry.setAttribute("aExtent", new THREE.Float32BufferAttribute(extent, 1));
  geometry.setIndex(index);
  return geometry;
}

// ── Shaders ──

/**
 * `lit` expects unit vectors and linear colours. The light comes from the upper left of
 * the viewer. White turns violet in the shade; powder keeps its strength there, because
 * shaded orange and yellow would be brown.
 */
const LIGHT = /* glsl */ `
  uniform vec3 uSun;
  vec3 lit(vec3 base, vec3 n, vec3 view, float powder) {
    float day = smoothstep(-0.45, 0.8, dot(n, uSun)), rim = pow(1.0 - max(dot(n, view), 0.0), 2.4);
    vec3 shade = mix(vec3(0.5, 0.42, 0.74), vec3(0.86, 0.72, 0.9), powder), edge = mix(vec3(0.56, 0.42, 0.82), vec3(0.88, 0.74, 0.92), powder);
    return base * mix(shade, vec3(1.0), day) * mix(vec3(1.0), edge, rim * 0.75);
  }`;

const POWDER = /* glsl */ `
  uniform sampler2D uPowder, uRing;
  vec3 ring(float place) { return textureLod(uRing, vec2(place, 0.5), 0.0).rgb; }
  // Powder on a ground: a soft veil that thickens, and grains that close up in the middle.
  vec3 dust(vec3 ground, float place, float spread, float thick, vec4 g, float lump, vec3 veil) {
    float own = place + (g.y - 0.5) * (0.03 + spread * 0.85);
    vec3 pigment = ring(own) * (0.93 + 0.14 * g.z) * mix(1.1, 0.9 + 0.14 * lump, smoothstep(0.35, 1.0, thick));
    float least = 0.07 + g.x * 0.6 + g.w * g.w * 0.2, cover = smoothstep(least, least + 0.2, thick);
    return mix(mix(ground, veil, 0.8 * pow(thick, 0.8)), pigment, cover);
  }`;

const LAND_VERTEX = /* glsl */ `
  attribute float aOwner;
  uniform sampler2D uLands;
  varying vec3 vPoint;
  flat varying vec4 vDye, vFrom, vBefore;
  void main() {
    int owner = int(aOwner + 0.5);
    vDye = texelFetch(uLands, ivec2(owner, 0), 0);
    vFrom = texelFetch(uLands, ivec2(owner, 1), 0);
    vBefore = texelFetch(uLands, ivec2(owner, 2), 0);
    vPoint = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }`;

const LAND_FRAGMENT = /* glsl */ `
  ${LIGHT} ${MAPPING} ${NOISE} ${GRAINS} ${POWDER}
  uniform float uGrain;
  varying vec3 vPoint;
  flat varying vec4 vDye, vFrom, vBefore;
  void main() {
    vec3 up = normalize(vPoint), view = normalize(cameraPosition - vPoint);
    vec4 lies = texture2D(uPowder, onMap(up));
    vec3 step3 = fwidth(up);
    vec4 g = grains(up, max(length(step3), 1e-5) * uGrain);
    float cloud = noise(up * 11.0), place = placeIn(lies), amount = lies.a, spread = lies.b;
    if (vDye.y + vBefore.y > 0.0) {
      // The dye runs from where the powder hit to the borders, with an uneven front.
      float run = arc(up, vFrom.xyz) + (cloud - 0.5) * 0.09 + (g.x - 0.5) * 0.02;
      float here = smoothstep(vFrom.w, vFrom.w - mix(0.14, 0.05, step(0.9, vDye.y)), run);
      vec2 dye = mix(vBefore.xy, vDye.xy, here);
      if (vBefore.y <= 0.0) dye = vec2(vDye.x, vDye.y * here);
      float hold = dye.y * (0.84 + 0.3 * cloud);
      float share = clamp(hold * 1.15, 0.0, 1.0) * 0.94;
      place = amount < 0.004 ? dye.x : place + wayBetween(place, dye.x) * share;
      spread *= 1.0 - share * 0.85;
      amount = max(amount * 0.84, hold * 1.2);
    } else amount *= 0.84;
    vec3 color = dust(vec3(1.0, 0.99, 0.985), place, spread, min(1.0, amount), g, cloud * 0.6 + noise(up * 37.0) * 0.4, ring(place));
    color = lit(color, up, view, smoothstep(0.1, 0.6, amount));
    color += (ring(vDye.x) * 0.5 + 0.3) * vDye.z;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;

const SEA_FRAGMENT = /* glsl */ `
  ${LIGHT} ${MAPPING} ${GRAINS} ${POWDER}
  uniform float uGrain;
  varying vec3 vPoint;
  float line(float x) { float w = fwidth(x) * 0.8; return 1.0 - smoothstep(w * 0.4, w * 1.4, abs(fract(x - 0.5) - 0.5)); }
  void main() {
    vec3 up = normalize(vPoint), view = normalize(cameraPosition - vPoint);
    vec4 lies = texture2D(uPowder, onMap(up));
    vec4 g = grains(up, max(length(fwidth(up)), 1e-5) * uGrain * 0.9);
    vec3 water = vec3(0.665, 0.6, 0.845);
    // A quiet grid every 30 degrees shows that the white ball turns.
    float lat = asin(clamp(up.y, -1.0, 1.0)) / 3.1415927 * 6.0, lng = atan(-up.z, up.x) / TAU * 12.0;
    float grid = max(line(lat), abs(up.y) < 0.985 ? line(lng) : 0.0);
    water = mix(water, vec3(0.45, 0.37, 0.7), grid * 0.32);
    // Water takes less colour than land: only the thick middle closes, the rest stays loose dust.
    float place = placeIn(lies), thick = lies.a * 0.6;
    // A thin veil of yellow on lavender would be beige. So the ground gets paler there and the fringe leans towards rose.
    vec3 tint = ring(place);
    float warm = clamp((tint.r + tint.g) * 0.62 - tint.b, 0.0, 1.0);
    water = mix(water, vec3(0.97, 0.92, 0.95), warm * smoothstep(0.02, 0.75, lies.a) * 0.85);
    vec3 color = dust(water, place, lies.b, thick, g, 0.5, mix(tint, ring(place - 0.13), warm * smoothstep(0.55, 0.1, lies.a)));
    gl_FragColor = vec4(lit(color, up, view, smoothstep(0.1, 0.6, lies.a)), 1.0);
    #include <colorspace_fragment>
  }`;

const RIBBON_VERTEX = /* glsl */ `
  attribute vec3 aSide; attribute float aAcross, aExtent; attribute vec2 aOwners;
  uniform sampler2D uLands;
  uniform float uPixel, uWidth, uClose;
  varying float vAcross; varying vec3 vPoint;
  flat varying vec2 vDye;
  void main() {
    vAcross = aAcross; vPoint = position;
    vec4 a = texelFetch(uLands, ivec2(int(aOwners.x + 0.5), 0), 0), b = texelFetch(uLands, ivec2(int(aOwners.y + 0.5), 0), 0);
    vDye = a.y > b.y ? a.xy : b.xy;
    float pixel = -(viewMatrix * vec4(position, 1.0)).z * uPixel;
    // Thinner on the whole globe than close up, and hardly there around islets of a few pixels.
    float width = min(uWidth * mix(0.72, 1.0, uClose), 0.3 + aExtent / pixel * 0.16);
    gl_Position = projectionMatrix * viewMatrix * vec4(position + aSide * pixel * width * 0.5, 1.0);
  }`;

/** Violet pencil on white, a darker shade of the powder where the ground is dyed. */
const RIBBON_FRAGMENT = /* glsl */ `
  ${LIGHT} ${MAPPING}
  uniform sampler2D uPowder, uRing;
  uniform vec3 uTone;
  varying float vAcross; varying vec3 vPoint;
  flat varying vec2 vDye;
  void main() {
    vec3 up = normalize(vPoint);
    vec4 lies = texture2D(uPowder, onMap(up));
    float dyed = smoothstep(0.3, 0.8, vDye.y), place = dyed > 0.0 ? vDye.x : placeIn(lies), thick = max(dyed, smoothstep(0.15, 0.6, lies.a));
    vec3 ink = textureLod(uRing, vec2(place, 0.5), 0.0).rgb;
    ink = mix(uTone, ink * 0.36, thick);
    gl_FragColor = vec4(lit(ink, up, normalize(cameraPosition - vPoint), thick), smoothstep(1.0, 0.45, abs(vAcross)));
    #include <colorspace_fragment>
  }`;

const DOT_VERTEX = /* glsl */ `
  attribute float aOwner, aSize;
  uniform sampler2D uLands, uRing;
  uniform float uRatio, uClose, uPixel;
  varying vec4 vInk; varying float vRadius;
  void main() {
    vec4 dye = texelFetch(uLands, ivec2(int(aOwner + 0.5), 0), 0);
    vInk = vec4(textureLod(uRing, vec2(dye.x, 0.5), 0.0).rgb, dye.y);
    vec4 at = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * at;
    vec3 n = normalize(position), view = normalize(cameraPosition - position);
    vRadius = mix(3.4, 8.5, uClose) * smoothstep(0.02, 0.2, dot(n, view)) * (1.0 + dye.z * 0.6);
    // Once the island itself is large enough, the ring around it is not needed.
    vRadius *= smoothstep(1.3, 0.8, aSize / (uPixel * -at.z) / 8.5);
    gl_PointSize = (vRadius * 2.0 + 2.0) * uRatio;
  }`;

const DOT_FRAGMENT = /* glsl */ `
  uniform float uRatio, uClose;
  varying vec4 vInk; varying float vRadius;
  void main() {
    if (vRadius < 1.0) discard;
    float far = length(gl_PointCoord - 0.5) * (vRadius * 2.0 + 2.0), soft = 0.7 / uRatio;
    float ring = smoothstep(vRadius + soft, vRadius - soft, far) * smoothstep(vRadius - 1.5 - soft, vRadius - 1.5 + soft, far), fill = smoothstep(vRadius + soft, vRadius - soft, far) * vInk.a;
    float shown = max(ring * mix(0.45, 0.75, uClose), fill);
    if (shown < 0.02) discard;
    gl_FragColor = vec4(mix(vec3(0.16, 0.09, 0.36), vInk.rgb, clamp(vInk.a * 1.6, 0.0, 1.0)), shown);
    #include <colorspace_fragment>
  }`;

interface Wave { owner: number; age: number; seconds: number; span: number }

export class WhiteGlobe {
  readonly group = new THREE.Group();
  readonly sun = { value: new THREE.Vector3(0, 1, 0) };
  readonly triangles: number;
  /** Around countries that are only a dot on the globe. */
  readonly rings: THREE.Points;
  /** All colours of the powders as a texture. */
  readonly tones: THREE.DataTexture;
  private readonly table: Float32Array;
  private readonly lands: THREE.DataTexture;
  private readonly pixel = { value: 0.001 };
  private readonly ratio = { value: 1 };
  private readonly close = { value: 0 };
  private readonly grain = { value: 1.7 };
  private readonly width: number;
  private waves: Wave[] = [];
  private glowing = new Map<number, number>();

  constructor(private readonly atlas: Atlas, powder: PowderMap) {
    this.width = atlas.keys.length;
    this.table = new Float32Array(this.width * ROWS * 4);
    this.lands = new THREE.DataTexture(this.table, this.width, ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.lands.needsUpdate = true;
    const ring = new THREE.DataTexture(ringPixels(), 256, 1, THREE.RGBAFormat);
    ring.colorSpace = THREE.SRGBColorSpace;
    ring.wrapS = THREE.RepeatWrapping;
    ring.magFilter = ring.minFilter = THREE.LinearFilter;
    ring.needsUpdate = true;
    const shared = { uSun: this.sun, uPowder: powder.uniform, uRing: { value: ring }, uLands: { value: this.lands }, uGrain: this.grain };
    const land = new THREE.Mesh(landGeometry(atlas), new THREE.ShaderMaterial({ uniforms: shared, vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT }));
    const sea = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 90), new THREE.ShaderMaterial({ uniforms: shared, vertexShader: "varying vec3 vPoint; void main() { vPoint = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: SEA_FRAGMENT }));
    land.renderOrder = 1; sea.renderOrder = 2;
    this.tones = ring;
    this.rings = this.dots(ring);
    this.group.add(land, sea, this.ribbons(atlas.borders, shared, 1.7, "#ab9bd6", 3), this.ribbons(atlas.coasts, shared, 1.9, "#9a87cd", 4), this.rings);
    for (const child of this.group.children) child.frustumCulled = false;
    this.triangles = this.group.children.reduce((sum, child) => sum + ((child as THREE.Mesh).geometry.index?.count ?? 0) / 3, 0);
  }

  /** Dyes a country from a place on it. Amounts below 1 leave it dusted. */
  dye(key: string, place: number, amount: number, from: Vec3, seconds: number, limit = Infinity) {
    const owner = this.atlas.owners.get(key);
    if (owner === undefined) return;
    const now = owner * 4, wave = now + this.width * 4, before = wave + this.width * 4;
    this.table[before] = this.table[now];
    this.table[before + 1] = this.table[now + 1];
    this.table[now] = place;
    this.table[now + 1] = amount;
    const span = Math.min(limit, spanFrom(this.atlas, owner, from) + 0.12);
    this.table.set([...from, seconds > 0 ? 0 : span], wave);
    this.waves = this.waves.filter((other) => other.owner !== owner);
    if (seconds > 0) this.waves.push({ owner, age: 0, seconds, span });
    this.lands.needsUpdate = true;
  }

  /** Lets a country light up for a moment. */
  flash(key: string, strength = 1) {
    const owner = this.atlas.owners.get(key);
    if (owner !== undefined) this.glowing.set(owner, strength);
  }

  update(dt: number, view: { pixel: number; ratio: number; distance: number }) {
    this.pixel.value = view.pixel;
    this.ratio.value = view.ratio;
    this.close.value = THREE.MathUtils.smoothstep(4.2 - view.distance, 0, 2.6);
    if (!this.waves.length && !this.glowing.size) return;
    for (const wave of this.waves) {
      wave.age += dt / wave.seconds;
      this.table[(wave.owner + this.width) * 4 + 3] = wave.span * (1 - (1 - Math.min(1, wave.age)) ** 2.2);
    }
    this.waves = this.waves.filter((wave) => wave.age < 1);
    for (const [owner, strength] of this.glowing) {
      const next = strength - dt / 1.1;
      if (next <= 0) this.glowing.delete(owner); else this.glowing.set(owner, next);
      this.table[owner * 4 + 2] = Math.max(0, next) ** 2;
    }
    this.lands.needsUpdate = true;
  }

  private ribbons(edges: Edge[], shared: Record<string, { value: unknown }>, width: number, tone: string, order: number) {
    const mesh = new THREE.Mesh(ribbonGeometry(edges), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      uniforms: { ...shared, uPixel: this.pixel, uClose: this.close, uWidth: { value: width }, uTone: { value: new THREE.Color(tone) } },
      vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT,
    }));
    mesh.renderOrder = order;
    return mesh;
  }

  private dots(ring: THREE.DataTexture) {
    const position: number[] = [], owners: number[] = [], sizes: number[] = [];
    this.atlas.keys.forEach((key, owner) => {
      const breadth = breadthOf(this.atlas, owner);
      if (breadth > 0.3 || !/^[A-Z]{3}$/.test(key)) return;
      const { lat, lng } = middleOf(this.atlas, owner);
      position.push(...toVec3(lat, lng, DOTS));
      owners.push(owner);
      sizes.push(breadth * RAD);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("aOwner", new THREE.Float32BufferAttribute(owners, 1));
    geometry.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));
    // A sprite is flat and would sink into the ball on one side: the shader hides those behind it.
    const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { uLands: { value: this.lands }, uRing: { value: ring }, uRatio: this.ratio, uClose: this.close, uPixel: this.pixel },
      vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT,
    }));
    points.renderOrder = 5;
    return points;
  }
}

/** Light from the upper left of the camera, wherever it is. */
export function sunFor(camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
  return out.set(-0.5, 0.62, 0.72).normalize().transformDirection(camera.matrixWorld);
}
