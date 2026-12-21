import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { placeOnGlobe } from "@/components/globe/objects";
import { toVec3, type Vec3 } from "@/components/globe/math";
import type { CourierCity } from "./cities";

/** Flat-shaded material shared by plane, clouds, houses and pick-ups. Follows the sun of the globe. */
export function toyMaterial(sun: THREE.Vector3, options: { glow?: number; fadeNear?: number; windows?: boolean; vertexColors?: boolean } = {}) {
  return new THREE.ShaderMaterial({
    vertexColors: options.vertexColors ?? false,
    defines: { ...(options.windows ? { WINDOWS: "" } : {}) },
    uniforms: { uSun: { value: sun }, uGlow: { value: options.glow ?? 0 }, uFade: { value: options.fadeNear ?? 0 }, uFlash: { value: 0 } },
    vertexShader: `varying vec3 vWorld, vTint; varying vec2 vUv2; varying float vSeed;
      void main() {
        mat4 m = modelMatrix;
        vTint = vec3(1.0);
        vSeed = 0.0;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
          vSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(127.1, 311.7, 74.7))) * 4375.5);
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint *= instanceColor;
        #endif
        #ifdef USE_COLOR
          vTint *= color;
        #endif
        vec4 world = m * vec4(position, 1.0);
        vWorld = world.xyz;
        vUv2 = vec2(position.x + position.z, position.y);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `uniform vec3 uSun; uniform float uGlow, uFade, uFlash; varying vec3 vWorld, vTint; varying vec2 vUv2; varying float vSeed;
      void main() {
        float d = length(cameraPosition - vWorld);
        if (uFade > 0.0) {
          // Screen-door fade: nothing opaque ever jumps in front of the pilot.
          float keep = smoothstep(uFade * 0.45, uFade, d);
          float grid = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (keep < grid + 0.001) discard;
        }
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 up = normalize(vWorld);
        float day = smoothstep(-0.14, 0.26, dot(up, uSun));
        float warm = smoothstep(0.4, 0.05, dot(up, uSun));
        vec3 sunlight = mix(vec3(1.0, 0.97, 0.9), vec3(1.25, 0.72, 0.45), warm);
        vec3 light = vec3(0.13, 0.17, 0.32) + vec3(0.1, 0.12, 0.2) * max(dot(n, up), 0.0);
        light = mix(light, vec3(0.36, 0.42, 0.52) + sunlight * max(dot(n, uSun), 0.0) * 0.85 + 0.12 * max(dot(n, up), 0.0), day);
        vec3 color = vTint * light + vTint * uGlow;
        #ifdef WINDOWS
          float side = 1.0 - smoothstep(0.5, 0.8, abs(dot(n, up)));
          vec2 cell = vec2(vUv2.x * 4.0, vUv2.y * 7.0);
          float lit = step(0.35, fract(sin(dot(floor(cell) + vSeed * 40.0, vec2(12.9898, 78.233))) * 43758.5));
          float pane = step(0.22, fract(cell.x)) * step(0.3, fract(cell.y));
          color += vec3(1.0, 0.66, 0.26) * lit * pane * side * (1.0 - day) * 1.1;
          color *= 1.0 - 0.28 * pane * side * day;
        #endif
        color += uFlash * vec3(0.55, 0.6, 1.0);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function paint(geometry: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute("uv");
  flat.deleteAttribute("normal");
  const c = new THREE.Color(color), count = flat.getAttribute("position").count, data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(data, 3));
  return flat;
}
function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Small propeller mail plane, nose along +Z, about two units long. */
export function planeGeometry() {
  const red = "#ff4d3d", cream = "#fff4dc", navy = "#23406e", glass = "#7fd8ff", dark = "#2b2f3a";
  const body = new THREE.CylinderGeometry(0.235, 0.1, 1.5, 9).rotateX(Math.PI / 2).scale(1, 1.12, 1).translate(0, 0, -0.1);
  const nose = new THREE.CylinderGeometry(0.15, 0.235, 0.3, 9).rotateX(Math.PI / 2).scale(1, 1.12, 1).translate(0, 0, 0.8);
  const wing = (side: 1 | -1) => {
    const g = new THREE.BoxGeometry(1.15, 0.055, 0.46), p = g.getAttribute("position");
    // Tapered and slightly raised towards the tip.
    for (let i = 0; i < p.count; i++) { const out = (p.getX(i) * side + 0.575) / 1.15; p.setZ(i, p.getZ(i) * (1 - 0.42 * out) - 0.07 * out); p.setY(i, p.getY(i) * (1 - 0.4 * out) + 0.13 * out); }
    return g.translate(side * 0.7, 0.1, 0.22);
  };
  const stripe = (side: 1 | -1) => new THREE.BoxGeometry(0.17, 0.075, 0.34).rotateZ(side * 0.11).translate(side * 1.02, 0.19, 0.18);
  const tail = (side: 1 | -1) => new THREE.BoxGeometry(0.5, 0.045, 0.24).translate(side * 0.28, 0.08, -0.78);
  const fin = new THREE.BoxGeometry(0.05, 0.46, 0.3);
  const fp = fin.getAttribute("position");
  for (let i = 0; i < fp.count; i++) if (fp.getY(i) > 0) fp.setZ(i, fp.getZ(i) * 0.6 - 0.1);
  return merge([
    paint(body, red), paint(nose, cream), paint(new THREE.ConeGeometry(0.085, 0.17, 8).rotateX(Math.PI / 2).translate(0, 0, 1.02), dark),
    paint(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.85, 0.95, 1.5).translate(0, 0.17, 0.2), glass),
    paint(wing(1), red), paint(wing(-1), red), paint(stripe(1), cream), paint(stripe(-1), cream),
    paint(tail(1), red), paint(tail(-1), red), paint(fin.translate(0, 0.3, -0.76), navy),
    paint(new THREE.BoxGeometry(0.3, 0.2, 0.42).translate(0, -0.3, 0.1), "#d79a52"), paint(new THREE.BoxGeometry(0.31, 0.21, 0.07).translate(0, -0.3, 0.1), cream),
  ]);
}

export function propellerGeometry() {
  return merge([paint(new THREE.BoxGeometry(0.72, 0.075, 0.03), "#2b2f3a"), paint(new THREE.BoxGeometry(0.075, 0.72, 0.03), "#2b2f3a")]);
}

export function parcelGeometry() {
  return merge([
    paint(new THREE.BoxGeometry(0.7, 0.55, 0.7), "#d79a52"), paint(new THREE.BoxGeometry(0.72, 0.57, 0.16), "#fff4dc"), paint(new THREE.BoxGeometry(0.16, 0.57, 0.72), "#fff4dc"),
    paint(new THREE.SphereGeometry(0.95, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2.2).scale(1, 0.75, 1).translate(0, 1.15, 0), "#ff4d3d"),
  ]);
}

export function coinGeometry() {
  return merge([paint(new THREE.CylinderGeometry(1, 1, 0.24, 14).rotateX(Math.PI / 2), "#ffc531"), paint(new THREE.CylinderGeometry(0.62, 0.62, 0.32, 10).rotateX(Math.PI / 2), "#ffe48a")]);
}

export function canGeometry() {
  return merge([
    paint(new THREE.BoxGeometry(1.35, 1.6, 0.7), "#23c78a"), paint(new THREE.BoxGeometry(0.28, 0.9, 0.78), "#f2fff9"), paint(new THREE.BoxGeometry(0.9, 0.28, 0.78), "#f2fff9"),
    paint(new THREE.BoxGeometry(0.75, 0.16, 0.24).translate(-0.1, 1.05, 0), "#148a5e"), paint(new THREE.CylinderGeometry(0.15, 0.15, 0.34, 6).translate(0.5, 0.95, 0), "#f2fff9"),
  ]);
}

function sequence(seed: number) {
  let state = seed;
  return () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
}

/** A handful of towers for every city, all in one draw call. */
export function buildCities(cities: readonly CourierCity[], radiusAt: (lat: number, lng: number) => number, sun: THREE.Vector3) {
  const per = 9, mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), toyMaterial(sun, { windows: true }), cities.length * per);
  // Crowded maps get smaller towns, so Europe stays readable on hard.
  const crowd = cities.length > 200 ? 0.68 : cities.length > 100 ? 0.82 : 1;
  const holder = new THREE.Object3D(), tower = new THREE.Object3D(), matrix = new THREE.Matrix4(), tint = new THREE.Color();
  const palette = ["#f3eadb", "#e6d5c0", "#c9d6e6", "#f0c9a4", "#b8c4d6", "#e9e2f0"];
  cities.forEach((city, c) => {
    const random = sequence(c * 7919 + 11);
    placeOnGlobe(holder, city.lat, city.lng, radiusAt(city.lat, city.lng) - 0.001);
    holder.updateMatrix();
    const size = crowd * (city.tier === 1 ? 1.15 : city.tier === 2 ? 0.95 : 0.8);
    for (let i = 0; i < per; i++) {
      const angle = i * 2.4 + random(), out = i === 0 ? 0 : 0.0045 + Math.sqrt(i / per) * 0.0085;
      const width = 0.0036 + random() * 0.0026, tall = (i === 0 ? 0.021 : 0.0055 + random() * 0.011 * (1.2 - i / per)) * size;
      tower.position.set(Math.cos(angle) * out * size, 0, Math.sin(angle) * out * size);
      tower.rotation.y = random() * 1.5;
      tower.scale.set(width * crowd, tall, width * crowd * (0.8 + random() * 0.4));
      tower.updateMatrix();
      mesh.setMatrixAt(c * per + i, matrix.multiplyMatrices(holder.matrix, tower.matrix));
      mesh.setColorAt(c * per + i, tint.set(palette[Math.floor(random() * palette.length)]));
    }
  });
  mesh.frustumCulled = false;
  return mesh;
}

/** Puffy fair-weather clouds in one draw call. */
export function buildClouds(count: number, sun: THREE.Vector3, avoid: Vec3) {
  const puffs = 5, mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), toyMaterial(sun, { fadeNear: 0.2 }), count * puffs);
  const holder = new THREE.Object3D(), puff = new THREE.Object3D(), matrix = new THREE.Matrix4(), random = sequence(4242), tint = new THREE.Color();
  for (let c = 0; c < count; c++) {
    let lat = 0, lng = 0;
    do {
      lat = Math.asin(random() * 1.86 - 0.93) * (180 / Math.PI);
      lng = random() * 360 - 180;
    } while (toVec3(lat, lng).reduce((sum, v, i) => sum + v * avoid[i], 0) > 0.985);
    placeOnGlobe(holder, lat, lng, 1.042 + random() * 0.012);
    holder.rotateY(random() * 6.28);
    holder.updateMatrix();
    const size = 0.75 + random() * 0.8;
    for (let i = 0; i < puffs; i++) {
      const r = (i === 0 ? 0.013 : 0.006 + random() * 0.006) * size;
      puff.position.set((i === 0 ? 0 : (i - 2.5) * 0.0105) * size, r * 0.25, (random() - 0.5) * 0.012 * size);
      puff.scale.set(r * 1.25, r * 0.72, r);
      puff.updateMatrix();
      mesh.setMatrixAt(c * puffs + i, matrix.multiplyMatrices(holder.matrix, puff.matrix));
      mesh.setColorAt(c * puffs + i, tint.setScalar(0.93 + random() * 0.15));
    }
  }
  mesh.frustumCulled = false;
  return mesh;
}

/** One storm: a dark anvil of puffs with a bolt underneath. */
export class StormModel {
  readonly group = new THREE.Group();
  id = 0;
  private readonly cloud: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bolt: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private grow = 0;
  constructor(sun: THREE.Vector3, private readonly phase: number) {
    const material = toyMaterial(sun, { glow: 0.03, fadeNear: 0.16 }), puff = new THREE.Object3D(), tint = new THREE.Color(), random = sequence(77 + Math.floor(phase * 1000));
    this.cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), material, 11);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, out = i === 0 ? 0 : 0.012 + (i / 11) * 0.02, r = i === 0 ? 0.022 : 0.011 + random() * 0.007;
      puff.position.set(Math.cos(a) * out, 0.05 + random() * 0.012, Math.sin(a) * out);
      puff.scale.set(r * 1.15, r * 0.85, r * 1.15);
      puff.updateMatrix();
      this.cloud.setMatrixAt(i, puff.matrix);
      this.cloud.setColorAt(i, tint.setHSL(0.68, 0.24, 0.24 + random() * 0.12));
    }
    this.cloud.frustumCulled = false;
    const shape = new THREE.Shape([[0, 0.05], [0.008, 0.05], [0.002, 0.03], [0.009, 0.03], [-0.003, 0.0], [0.001, 0.022], [-0.006, 0.022]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.bolt = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xfff3a8, side: THREE.DoubleSide }));
    this.group.add(this.cloud, this.bolt);
    this.group.visible = false;
  }
  place(id: number, at: Vec3) {
    this.id = id;
    this.grow = 0;
    this.group.position.set(at[0], at[1], at[2]);
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.group.position.clone().normalize());
    this.group.visible = true;
  }
  update(dt: number, time: number, calm: boolean) {
    this.grow = Math.min(1, this.grow + dt * 1.2);
    this.group.scale.setScalar(0.2 + 0.8 * this.grow);
    this.cloud.rotation.y = time * 0.25 + this.phase;
    const beat = (time * 0.7 + this.phase) % 1.6, flash = calm ? 0 : beat < 0.09 ? 1 : beat > 0.15 && beat < 0.21 ? 0.7 : 0;
    this.cloud.material.uniforms.uFlash.value = flash * 0.5;
    this.bolt.visible = calm || flash > 0;
    this.bolt.rotation.y = this.phase * 9 + Math.floor(time);
  }
}

/** Two fading ribbons behind the wing tips; one draw call, updated in place. */
export class Trails {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly n = 44;
  private readonly points: THREE.Vector3[][] = [[], []];
  private readonly position: THREE.BufferAttribute;
  private clock = 0;
  constructor() {
    const vertices = this.n * 2 * 2, geometry = new THREE.BufferGeometry(), age = new Float32Array(vertices), index: number[] = [];
    this.position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let r = 0; r < 2; r++) for (let i = 0; i < this.n; i++) {
      const v = (r * this.n + i) * 2;
      age[v] = age[v + 1] = i / (this.n - 1);
      if (i < this.n - 1) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("age", new THREE.BufferAttribute(age, 1));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color("#bfe4ff") }, uPower: { value: 0.3 } },
      vertexShader: "attribute float age; varying float vAge; void main() { vAge = age; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uColor; uniform float uPower; varying float vAge; void main() { gl_FragColor = vec4(uColor * pow(1.0 - vAge, 1.5) * uPower, 1.0); }",
    }));
    this.mesh.frustumCulled = false;
  }
  update(dt: number, tips: [THREE.Vector3, THREE.Vector3], side: THREE.Vector3, power: number) {
    this.clock += dt;
    const push = this.clock > 0.024;
    if (push) this.clock = 0;
    this.points.forEach((line, r) => {
      if (!line.length) for (let i = 0; i < this.n; i++) line.push(tips[r].clone());
      if (push) { const oldest = line.pop()!; line.unshift(oldest.copy(tips[r])); } else line[0].copy(tips[r]);
      for (let i = 0; i < this.n; i++) {
        const p = line[i], v = (r * this.n + i) * 2, w = 0.0011 * (1 - i / this.n);
        this.position.setXYZ(v, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
        this.position.setXYZ(v + 1, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
      }
    });
    this.position.needsUpdate = true;
    const u = this.mesh.material.uniforms;
    u.uPower.value += (0.22 + power * 0.8 - u.uPower.value) * Math.min(1, dt * 8);
  }
}

/** Fixed pool of glowing sparks; one draw call. */
export class Sparks {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly n = 180;
  private readonly position = new Float32Array(this.n * 3);
  private readonly tint = new Float32Array(this.n * 3);
  private readonly look = new Float32Array(this.n * 2);
  private readonly velocity = new Float32Array(this.n * 3);
  private readonly life = new Float32Array(this.n);
  private readonly span = new Float32Array(this.n).fill(1);
  private next = 0;
  private readonly color = new THREE.Color();
  constructor(pixelRatio: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("tint", new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("look", new THREE.BufferAttribute(this.look, 2).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: pixelRatio } },
      vertexShader: "attribute vec3 tint; attribute vec2 look; uniform float uScale; varying vec3 vTint; void main() { vTint = tint * look.x; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(64.0, look.y * uScale / max(0.05, -mv.z)) * step(0.001, look.x); }",
      fragmentShader: "varying vec3 vTint; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vTint * smoothstep(0.5, 0.0, d), 1.0); }",
    }));
    this.points.frustumCulled = false;
  }
  emit(at: Vec3, count: number, color: string, speed: number, seconds: number, size = 2.4, drift: Vec3 = [0, 0, 0]) {
    this.color.set(color);
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      const a = Math.random() * 6.28, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z), v = speed * (0.4 + Math.random() * 0.6);
      this.position.set(at, i * 3);
      this.velocity.set([Math.cos(a) * r * v + drift[0], z * v + drift[1], Math.sin(a) * r * v + drift[2]], i * 3);
      this.tint.set([this.color.r, this.color.g, this.color.b], i * 3);
      this.look[i * 2 + 1] = size * (0.6 + Math.random() * 0.8);
      this.life[i] = this.span[i] = seconds * (0.6 + Math.random() * 0.4);
    }
  }
  update(dt: number) {
    const drag = Math.exp(-2.2 * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.look[i * 2] = 0; continue; }
      this.life[i] -= dt;
      this.look[i * 2] = Math.max(0, this.life[i] / this.span[i]);
      for (let c = 0; c < 3; c++) { this.position[i * 3 + c] += this.velocity[i * 3 + c] * dt; this.velocity[i * 3 + c] *= drag; }
    }
    for (const name of ["position", "tint", "look"]) this.points.geometry.getAttribute(name).needsUpdate = true;
  }
}
