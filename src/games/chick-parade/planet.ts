import * as THREE from "three";
import { toLatLng, toVec3, type Vec3 } from "@/components/globe/math";
import { EASTER_ISLAND, GRID_H, GRID_W, isLand, scaleAt, type Line, type World } from "./world";

/**
 * The planet as an iced biscuit: every country is a pool of sugar icing with
 * piped white edges, the coast shows the biscuit underneath, and the sea has
 * the shore lines of old maps.
 */

/** Thickness of the land where the world is drawn at full size. */
export const LIFT = 0.0165;
/** Icing colours, one per tint of the world. */
export const ICING = ["#ffd977", "#93dfa4", "#ffb791", "#c9b1f5", "#ff9dbd", "#c3dc72"];
export const DAWN = { top: "#2a2566", high: "#6d4aa8", low: "#f08fae", ground: "#ffd7a3" };

/** Light shared by everything on the planet. `lit` expects unit vectors and linear colours. */
export const LIGHT = /* glsl */ `
  uniform vec3 uSun;
  vec3 lit(vec3 base, vec3 n, vec3 view, float gloss) {
    float d = clamp(dot(n, uSun) * 0.6 + 0.4, 0.0, 1.0);
    d = d * d * (3.0 - 2.0 * d);
    vec3 color = base * mix(vec3(0.42, 0.36, 0.62), vec3(1.12, 1.04, 0.94), d);
    float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0);
    color += vec3(1.0, 0.72, 0.78) * rim * 0.16;
    vec3 h = normalize(uSun + view);
    color += vec3(1.0, 0.95, 0.86) * gloss * pow(max(dot(n, h), 0.0), 48.0);
    return color;
  }`;

export interface Shared { uSun: { value: THREE.Vector3 }; uTime: { value: number }; /** World length of one pixel at full size. */ uPixel: { value: number } }

/** Radius of the ground: icing on land, water level at sea. */
export const groundAt = (world: World, lat: number, lng: number) => (isLand(world, lat, lng) ? 1 + LIFT * scaleAt(lat, lng) : 1);

const RAD = Math.PI / 180;

/** Flat equal-area picture of a piece around its middle, for cutting it into triangles. */
function flatten(ring: Line, lat0: number, lng0: number): THREE.Vector2[] {
  const s0 = Math.sin(lat0 * RAD), c0 = Math.cos(lat0 * RAD);
  return ring.map(([lng, lat]) => {
    const l = (lng - lng0) * RAD, s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), k = Math.sqrt(2 / Math.max(1e-6, 1 + s0 * s + c0 * c * Math.cos(l)));
    return new THREE.Vector2(k * c * Math.sin(l), k * (c0 * s - s0 * c * Math.cos(l)));
  });
}

/** Longest side of a triangle in radians before it is split, so that wide countries follow the ball. */
const SPLIT = 5.2 * RAD;

function landGeometry(world: World): THREE.BufferGeometry {
  const points: number[] = [], owner: number[] = [], index: number[] = [];
  for (const piece of world.pieces) {
    const outer = piece.rings[0], end = outer[outer.length - 1], polar = Math.abs(end[0] - outer[0][0]) > 300;
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (const [lng, lat] of outer) { west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat); }
    const lat0 = polar ? -90 : (south + north) / 2, lng0 = polar ? 0 : (west + east) / 2;
    const rings = piece.rings.map((ring) => ring.slice(0, -1)), flat = rings.map((ring) => flatten(ring, lat0, lng0));
    if (flat[0].length < 3) continue;
    const base = points.length / 3;
    for (const ring of rings) for (const [lng, lat] of ring) { points.push(...toVec3(lat, lng)); owner.push(piece.owner); }
    const all = flat.flat();
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat[0], flat.slice(1))) {
      const turn = (all[b].x - all[a].x) * (all[c].y - all[a].y) - (all[c].x - all[a].x) * (all[b].y - all[a].y);
      if (turn >= 0) index.push(base + a, base + b, base + c); else index.push(base + a, base + c, base + b);
    }
  }
  // Split long sides; neighbours split the same side at the same point.
  let faces = index;
  for (let round = 0; round < 7; round++) {
    const middles = new Map<number, number>(), next: number[] = [];
    let changed = false;
    const long = (a: number, b: number) => (points[a * 3] - points[b * 3]) ** 2 + (points[a * 3 + 1] - points[b * 3 + 1]) ** 2 + (points[a * 3 + 2] - points[b * 3 + 2]) ** 2 > SPLIT * SPLIT;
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
      const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]], ab = long(a, b), bc = long(b, c), ca = long(c, a);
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
    if (!changed) break;
  }
  const count = owner.length, position = new Float32Array(count * 3), country = new Float32Array(count), tint = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const p: Vec3 = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], { lat, lng } = toLatLng(p), r = 1 + LIFT * scaleAt(lat, lng);
    position.set([p[0] * r, p[1] * r, p[2] * r], i * 3);
    country[i] = owner[i];
    const code = world.codes[owner[i]];
    tint[i] = code === "GRL" || lat < -62 ? 6 : code === EASTER_ISLAND ? 7 : world.tints[owner[i]];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aOwner", new THREE.BufferAttribute(country, 1));
  geometry.setAttribute("aTint", new THREE.BufferAttribute(tint, 1));
  geometry.setIndex(faces);
  return geometry;
}

/** The biscuit under the icing: a wall along every coast. */
function wallGeometry(lines: Line[]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], high: number[] = [], index: number[] = [];
  for (const line of lines) {
    const start = position.length / 3;
    line.forEach(([lng, lat], i) => {
      const [ax, ay] = line[Math.max(0, i - 1)], [bx, by] = line[Math.min(line.length - 1, i + 1)], a = toVec3(ay, ax), b = toVec3(by, bx), p = toVec3(lat, lng), top = 1 + LIFT * scaleAt(lat, lng);
      const side = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...p)).normalize();
      for (const r of [top, 0.997]) { position.push(p[0] * r, p[1] * r, p[2] * r); normal.push(side.x, side.y, side.z); high.push(r === top ? 1 : 0); }
      if (i) { const k = start + i * 2; index.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("aHigh", new THREE.Float32BufferAttribute(high, 1));
  geometry.setIndex(index);
  return geometry;
}

/** Piped icing along lines: flat ribbons that are shaded like a round string. */
function pipingGeometry(lines: Line[]): THREE.BufferGeometry {
  const position: number[] = [], side: number[] = [], along: number[] = [], across: number[] = [], scale: number[] = [], index: number[] = [];
  const v = (p: [number, number]) => new THREE.Vector3(...toVec3(p[1], p[0]));
  for (const line of lines) {
    if (line.length < 2) continue;
    const start = position.length / 3, closed = line[0][0] === line[line.length - 1][0] && line[0][1] === line[line.length - 1][1];
    line.forEach((point, i) => {
      const p = v(point), before = i ? v(line[i - 1]) : closed ? v(line[line.length - 2]) : p, after = i < line.length - 1 ? v(line[i + 1]) : closed ? v(line[1]) : p;
      const into = p.clone().sub(before).normalize(), out = after.clone().sub(p).normalize(), way = into.clone().add(out);
      if (way.lengthSq() < 1e-6) way.copy(out.lengthSq() ? out : into);
      way.normalize();
      const s = scaleAt(point[1], point[0]), r = 1 + LIFT * s + 0.0009 * s, across3 = way.clone().cross(p).normalize();
      // Wider at corners, so the string keeps its thickness.
      const bend = into.lengthSq() && out.lengthSq() ? Math.min(1.6, 1 / Math.max(0.5, Math.sqrt((1 + into.dot(out)) / 2))) : 1;
      const cap = closed ? 0 : i === 0 ? -1 : i === line.length - 1 ? 1 : 0;
      for (const k of [-1, 1]) {
        position.push(p.x * r, p.y * r, p.z * r);
        side.push(across3.x * k * bend, across3.y * k * bend, across3.z * k * bend);
        along.push(way.x * cap, way.y * cap, way.z * cap);
        across.push(k);
        scale.push(s);
      }
      if (i) { const k = start + i * 2; index.push(k - 2, k, k - 1, k, k + 1, k - 1); }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 3));
  geometry.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 3));
  geometry.setAttribute("aAcross", new THREE.Float32BufferAttribute(across, 1));
  geometry.setAttribute("aScale", new THREE.Float32BufferAttribute(scale, 1));
  geometry.setIndex(index);
  return geometry;
}

function piping(lines: Line[], shared: Shared, width: number, tone: string, order: number) {
  const mesh = new THREE.Mesh(pipingGeometry(lines), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -order * 4,
    uniforms: { uSun: shared.uSun, uPixel: shared.uPixel, uWidth: { value: width }, uTone: { value: new THREE.Color(tone) } },
    vertexShader: `attribute vec3 aSide, aAlong; attribute float aAcross, aScale; uniform float uPixel, uWidth; varying vec3 vPoint, vSide; varying float vAcross;
      void main() {
        vAcross = aAcross; vSide = aSide * aAcross;
        vec3 p = position + (aSide + aAlong) * uPixel * uWidth * 0.5 * aScale;
        vPoint = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `${LIGHT} uniform vec3 uTone; varying vec3 vPoint, vSide; varying float vAcross;
      void main() {
        vec3 up = normalize(vPoint), n = normalize(vSide * vAcross + up * sqrt(max(0.05, 1.0 - vAcross * vAcross)) * 1.15);
        gl_FragColor = vec4(lit(uTone, n, normalize(cameraPosition - vPoint), 0.25), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = order;
  return mesh;
}

/** Distance to the next coast or border for the shaders, in degrees. */
function roomTexture(world: World): THREE.DataTexture {
  const data = new Uint16Array(GRID_W * GRID_H), soft = Float32Array.from(world.room, (room) => Math.min(40, room)), line = new Float32Array(GRID_W);
  // Slanted borders run over the grid in steps; two passes of blurring take them out.
  for (let round = 0; round < 2; round++) {
    for (let row = 0; row < GRID_H; row++) {
      const base = row * GRID_W;
      for (let x = 0; x < GRID_W; x++) line[x] = (soft[base + (x + GRID_W - 1) % GRID_W] + soft[base + x] * 2 + soft[base + (x + 1) % GRID_W]) / 4;
      soft.set(line, base);
    }
    for (let x = 0; x < GRID_W; x++) {
      let above = soft[x];
      for (let row = 0; row < GRID_H; row++) { const i = row * GRID_W + x, own = soft[i]; soft[i] = (above + own * 2 + soft[row < GRID_H - 1 ? i + GRID_W : i]) / 4; above = own; }
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(soft[i]);
  const texture = new THREE.DataTexture(data, GRID_W, GRID_H, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** The size of things at each place, for lines that keep their width on screen. */
function scaleTexture(): THREE.DataTexture {
  const w = 120, h = 60, data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = Math.round(scaleAt((y + 0.5) * 3 - 90, (x + 0.5) * 3 - 180) * 255);
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

const ON_MAP = /* glsl */ `
  uniform sampler2D uRoom, uScale;
  vec2 onMap(vec3 p) { return vec2(atan(-p.z, p.x) / 6.2831853 + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.1415927 + 0.5); }`;

export class Planet {
  readonly group = new THREE.Group();
  readonly shared: Shared = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uPixel: { value: 0.003 } };
  private readonly land: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private glow = 0;
  private glowing = false;

  constructor(readonly world: World) {
    const { shared } = this, maps = { uRoom: { value: roomTexture(world) }, uScale: { value: scaleTexture() } };
    const colors = [...ICING, "#f4fbff", "#a4dc8a"].map((c) => new THREE.Color(c));
    this.land = new THREE.Mesh(landGeometry(world), new THREE.ShaderMaterial({
      uniforms: { uSun: shared.uSun, uTime: shared.uTime, ...maps, uColors: { value: colors }, uOwner: { value: -1 }, uGlow: { value: 0 } },
      vertexShader: "attribute float aOwner, aTint; varying vec3 vPoint; varying float vOwner, vTint; void main() { vPoint = position; vOwner = aOwner; vTint = aTint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `${LIGHT} ${ON_MAP} uniform vec3 uColors[8]; uniform float uOwner, uGlow, uTime; varying vec3 vPoint; varying float vOwner, vTint;
        void main() {
          vec3 up = normalize(vPoint), view = normalize(cameraPosition - vPoint);
          vec2 at = onMap(up);
          float size = textureLod(uScale, at, 0.0).r, room = textureLod(uRoom, at, 0.0).r;
          vec3 east = normalize(vec3(up.z, 0.0, -up.x)), north = cross(up, east);
          // Icing runs down towards its edge.
          float reach = 1.5 * size, gap = 0.3 * size;
          vec2 one = vec2(gap / 360.0 / max(0.15, cos(asin(up.y))), gap / 180.0);
          float h0 = smoothstep(0.0, reach, room);
          float hx = smoothstep(0.0, reach, textureLod(uRoom, at + vec2(one.x, 0.0), 0.0).r) - h0, hy = smoothstep(0.0, reach, textureLod(uRoom, at + vec2(0.0, one.y), 0.0).r) - h0;
          vec3 n = normalize(up - (east * hx + north * hy) * 1.1);
          vec3 base = uColors[int(vTint + 0.5)];
          // Snow towards the poles.
          base = mix(base, vec3(0.9, 0.96, 1.0), smoothstep(0.9, 0.965, up.y) * 0.85);
          base *= mix(0.9, 1.0, h0);
          float on = 1.0 - step(0.5, abs(vOwner - uOwner));
          float pulse = 0.72 + 0.28 * sin(uTime * 5.0);
          base = mix(base, vec3(1.0, 0.66, 0.08), on * uGlow * pulse);
          vec3 color = lit(base, n, view, 0.16);
          color += vec3(1.0, 0.7, 0.2) * on * uGlow * pulse * 0.28;
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    const wall = new THREE.Mesh(wallGeometry(world.coasts), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uSun: shared.uSun },
      vertexShader: "attribute float aHigh; varying vec3 vPoint, vN; varying float vHigh; void main() { vPoint = position; vN = normal; vHigh = aHigh; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `${LIGHT} varying vec3 vPoint, vN; varying float vHigh;
        void main() {
          vec3 view = normalize(cameraPosition - vPoint), n = normalize(vN);
          if (dot(n, view) < 0.0) n = -n;
          vec3 base = mix(vec3(0.34, 0.13, 0.05), vec3(0.8, 0.45, 0.18), smoothstep(0.0, 0.75, vHigh));
          gl_FragColor = vec4(lit(base, n, view, 0.0), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    const sea = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 80), new THREE.ShaderMaterial({
      uniforms: { uSun: shared.uSun, uTime: shared.uTime, ...maps },
      vertexShader: "varying vec3 vPoint; void main() { vPoint = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `${LIGHT} ${ON_MAP} uniform float uTime; varying vec3 vPoint;
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        void main() {
          vec3 up = normalize(vPoint), view = normalize(cameraPosition - vPoint);
          vec2 at = onMap(up);
          float size = textureLod(uScale, at, 0.0).r, off = textureLod(uRoom, at, 0.0).r / size;
          float swell = noise(up * 9.0 / size + vec3(0.0, uTime * 0.25, 0.0)), ripple = noise(up * 26.0 / size - vec3(uTime * 0.3));
          off += (swell - 0.5) * 0.9;
          vec3 color = mix(vec3(0.27, 0.83, 0.78), vec3(0.055, 0.47, 0.62), smoothstep(0.2, 5.0, off));
          color = mix(color, vec3(0.03, 0.29, 0.5), smoothstep(4.0, 16.0, off));
          // Shore lines, as on old maps: closer and fainter the further out.
          float line = abs(fract(off / 1.55 - uTime * 0.16) - 0.5) * 2.0, width = fwidth(off) / 1.55 * 2.0;
          float shore = smoothstep(0.86 - width, 0.9 + width, line) * smoothstep(6.0, 1.2, off);
          color = mix(color, vec3(0.86, 1.0, 0.97), shore * 0.62);
          // Little wave strokes on the open sea, one in every other cell, coming and going.
          float lat = (at.y - 0.5) * 180.0, row = floor(lat / 5.5), across = max(6.0, floor(360.0 * cos((row + 0.5) * 5.5 * 0.0174533) / 9.0)), col = floor(at.x * across);
          vec3 dice = vec3(hash(vec3(row, col, 1.0)), hash(vec3(row, col, 2.0)), hash(vec3(row, col, 3.0)));
          vec2 w = vec2((fract(at.x * across) - 0.32 - dice.x * 0.36) * 9.0, (fract(lat / 5.5) - 0.35 - dice.y * 0.3) * 5.5);
          float thick = 0.1 + fwidth(lat) * 0.8, stroke = smoothstep(thick, thick * 0.35, abs(w.y + abs(sin(w.x * 1.75)) * 0.55)) * smoothstep(1.85, 1.7, abs(w.x)) * step(0.5, dice.z);
          color = mix(color, vec3(0.66, 0.95, 0.96), stroke * smoothstep(3.5, 6.0, off) * (0.3 + 0.3 * sin(uTime * 0.9 + dice.z * 40.0)));
          vec3 n = normalize(up + (vec3(ripple, swell, noise(up * 22.0 / size + 7.0)) - 0.5) * 0.06);
          gl_FragColor = vec4(lit(color, n, view, 0.2), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.group.add(sea, wall, this.land, piping(world.borders, shared, 2.6, "#fffdf6", 1), piping(world.coasts, shared, 3.6, "#fffdf6", 2));
    for (const child of this.group.children) child.frustumCulled = false;
  }

  /** Lights up one country, or none. */
  highlight(code: string | null) {
    this.glowing = code !== null;
    if (code !== null) this.land.material.uniforms.uOwner.value = this.world.codes.indexOf(code);
  }

  update(dt: number, time: number) {
    this.shared.uTime.value = time;
    this.glow += ((this.glowing ? 1 : 0) - this.glow) * (1 - Math.exp(-6 * dt));
    this.land.material.uniforms.uGlow.value = this.glow;
  }
}

/** Dawn around the planet: the sky glows along its edge and keeps its last stars further up. */
export function dawnSky(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: { uTop: { value: new THREE.Color(DAWN.top) }, uHigh: { value: new THREE.Color(DAWN.high) }, uLow: { value: new THREE.Color(DAWN.low) }, uGround: { value: new THREE.Color(DAWN.ground) }, uInverse: { value: new THREE.Matrix4() } },
    vertexShader: "uniform mat4 uInverse; varying vec3 vWay; varying vec2 vUv; void main() { vUv = uv; vec4 p = uInverse * vec4(position.xy, 1.0, 1.0); vWay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: `uniform vec3 uTop, uHigh, uLow, uGround; varying vec3 vWay; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 way = normalize(vWay);
        // How far this ray passes over the ground, and brighter towards the sunrise on the left.
        float over = length(cross(cameraPosition, way)) - 1.0, height = over / (0.34 + 0.12 * (1.0 - vUv.x));
        vec3 color = mix(uGround, uLow, smoothstep(0.0, 0.22, height));
        color = mix(color, uHigh, smoothstep(0.14, 0.62, height));
        color = mix(color, uTop, smoothstep(0.5, 1.25, height));
        vec3 cell = floor(way * 90.0), spot = fract(way * 90.0) - 0.5;
        float star = step(0.985, hash(cell.xy + cell.z * 7.31)) * smoothstep(0.22, 0.0, length(spot));
        color += star * smoothstep(0.55, 1.4, height) * 0.8;
        color += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.onBeforeRender = (_, __, camera) => { (mesh.material.uniforms.uInverse.value as THREE.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); mesh.material.uniformsNeedUpdate = true; };
  return mesh;
}
