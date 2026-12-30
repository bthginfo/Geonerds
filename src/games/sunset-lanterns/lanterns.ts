import * as THREE from "three";
import { damp, toVec3 } from "@/components/globe/math";
import { FANOUS_FRAGMENT, fanousGeometry, GLASS, GLASS_GLSL } from "./fanous";

/** What a lantern is on its way to. Sizes are heights on screen in pixels, so they never depend on the zoom. */
interface Target { size: number; lit: number; pool: number }

/**
 * Stands every lantern on its city: upright on the screen, leaning out where the ground faces the
 * viewer. All of it happens on the graphics card, so nothing is computed for still lanterns.
 */
const STAND = /* glsl */ `
attribute vec3 iPlace;
/** Height in pixels, how brightly it burns, colour of the glass, turn around its axis. */
attribute vec4 iLook;
uniform vec3 uUp, uSun;
uniform float uPixel, uTime, uFlicker;
varying float vLit, vTint, vShade;
vec3 axis, side, front;
float unit;
void stand() {
  vec3 ground = normalize(iPlace), eye = normalize(cameraPosition - iPlace);
  axis = normalize(uUp + ground * 0.6);
  side = normalize(cross(axis, eye));
  front = cross(side, axis);
  unit = iLook.x * uPixel * -(viewMatrix * vec4(iPlace, 1.0)).z;
  float height = dot(ground, uSun);
  vShade = smoothstep(-0.12, 0.2, height);
  vTint = iLook.z;
  vLit = iLook.y * (1.0 + uFlicker * (sin(uTime * 5.3 + iLook.w * 40.0) * 0.05 + sin(uTime * 12.7 + iLook.w * 90.0) * 0.03));
}
/** Same place on screen, but a little nearer: a leaning lantern must not sink into the ground behind it. */
vec4 lifted(vec3 world, float by) {
  vec4 seen = projectionMatrix * viewMatrix * vec4(world, 1.0), near = projectionMatrix * viewMatrix * vec4(world + normalize(cameraPosition - world) * by, 1.0);
  seen.z = near.z / near.w * seen.w;
  return seen;
}`;

const BODY_VERTEX = /* glsl */ `
${STAND}
attribute vec4 look;
varying vec4 vLook;
varying vec3 vPart, vEye, vWorldNormal;
void main() {
  stand();
  float s = sin(iLook.w * 6.283), c = cos(iLook.w * 6.283);
  vec3 part = vec3(position.x * c + position.z * s, position.y, position.z * c - position.x * s), n = vec3(normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s);
  vec3 world = iPlace + (side * part.x + axis * part.y + front * part.z) * unit, eye = cameraPosition - world;
  vLook = look;
  vPart = part;
  vEye = vec3(dot(eye, side), dot(eye, axis), dot(eye, front));
  vWorldNormal = side * n.x + axis * n.y + front * n.z;
  gl_Position = lifted(world, 0.09);
}`;

const HALO_VERTEX = /* glsl */ `
${STAND}
varying vec2 vAt;
void main() {
  stand();
  vAt = position.xy;
  // Where many small ones stand close together, their light must not add up to a white cloud.
  vLit *= (1.0 - vShade) * smoothstep(6.0, 46.0, iLook.x);
  vec3 eye = normalize(cameraPosition - iPlace), right = normalize(cross(uUp, eye));
  gl_Position = lifted(iPlace + axis * 0.42 * unit + (right * position.x + cross(eye, right) * position.y) * unit * 1.9 * step(0.01, vLit), 0.12);
  // The middle of the round Earth would cut an arc into a wide glow near its edge, so the glow moves in front of all of it.
  // Only behind the horizon the Earth hides it.
  vec4 front = projectionMatrix * vec4(0.0, 0.0, (1.0 - length(cameraPosition)) * 0.97, 1.0);
  gl_Position.z = mix(gl_Position.z / gl_Position.w, front.z / front.w, smoothstep(0.0, 0.16, dot(normalize(iPlace), eye))) * gl_Position.w;
}`;
const HALO_FRAGMENT = /* glsl */ `
varying float vLit, vTint, vShade;
varying vec2 vAt;
${GLASS_GLSL}
void main() {
  float d = length(vAt), glow = pow(max(1.0 - d, 0.0), 2.6);
  vec3 color = mix(vec3(1.0, 0.56, 0.2), glassColor(vTint), smoothstep(0.1, 0.9, d) * 0.45);
  gl_FragColor = vec4(color * glow * vLit * 0.62, 1.0);
}`;

const POOL_VERTEX = /* glsl */ `
${STAND}
attribute float iPool;
varying vec2 vAt;
varying float vPool;
void main() {
  stand();
  vAt = position.xy;
  vPool = iPool * vLit * (1.0 - vShade);
  vec3 up = normalize(iPlace), east = normalize(vec3(up.z + 1e-5, 0.0, -up.x)), north = cross(up, east);
  vec3 ground = normalize(up + (east * position.x + north * position.y) * unit * 1.35 * (0.55 + 0.45 * min(iPool, 1.3)) * step(0.01, vPool));
  gl_Position = projectionMatrix * viewMatrix * vec4(ground * 1.0028, 1.0);
}`;
const POOL_FRAGMENT = /* glsl */ `
varying float vLit, vTint, vShade, vPool;
varying vec2 vAt;
${GLASS_GLSL}
void main() {
  // Light through six panes and their tracery: petals of colour that melt into a warm middle.
  float r = length(vAt), turn = atan(vAt.y, vAt.x) * 3.0;
  float petal = smoothstep(0.0, 0.75, abs(sin(turn))), fade = pow(max(1.0 - r, 0.0), 1.7);
  float window = 0.55 + 0.45 * smoothstep(0.02, 0.16, abs(r - 0.52 - 0.1 * abs(sin(turn))));
  vec3 color = mix(glassColor(vTint), AMBER, smoothstep(-0.25, 0.25, sin(turn)));
  color = mix(vec3(1.0, 0.6, 0.24), color, smoothstep(0.05, 0.4, r)) * mix(1.0, petal * window, smoothstep(0.1, 0.42, r));
  gl_FragColor = vec4(color * fade * vPool * 0.6, 1.0);
}`;

/** Disc whose rings lie on the curved ground. */
function discGeometry(rings = 5, sides = 30) {
  const position = [0, 0, 0], index: number[] = [];
  for (let ring = 1; ring <= rings; ring++) for (let i = 0; i < sides; i++) position.push(Math.cos((i / sides) * Math.PI * 2) * (ring / rings), Math.sin((i / sides) * Math.PI * 2) * (ring / rings), 0);
  for (let i = 0; i < sides; i++) index.push(0, 1 + i, 1 + ((i + 1) % sides));
  for (let ring = 1; ring < rings; ring++) for (let i = 0; i < sides; i++) {
    const a = 1 + (ring - 1) * sides + i, b = 1 + (ring - 1) * sides + ((i + 1) % sides);
    index.push(a, a + sides, b + sides, a, b + sides, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Light on the ground is only for the lanterns of the questions. */
const POOLS = 16;

/** One lantern for every city of the day, in three draw calls: light on the ground, halos, lanterns. */
export class Lanterns {
  readonly group = new THREE.Group();
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly poolPlace = dynamic(POOLS, 3);
  private readonly poolLook = dynamic(POOLS, 4);
  private readonly pool = dynamic(POOLS, 1);
  /** Lantern → its light on the ground. */
  private readonly slots = new Map<number, number>();
  private readonly now: Target[];
  private readonly goal: Target[];
  /** Extra brightness right after lighting up, fading away. */
  private readonly flare: Float32Array;
  private readonly uniforms: { uUp: { value: THREE.Vector3 }; uSun: { value: THREE.Vector3 }; uPixel: { value: number }; uTime: { value: number }; uFlicker: { value: number } };
  private moving = true;

  constructor(places: { lat: number; lng: number }[], sun: THREE.Vector3, private readonly still: boolean) {
    const count = places.length;
    this.place = dynamic(count, 3);
    this.look = dynamic(count, 4);
    places.forEach(({ lat, lng }, i) => {
      this.place.setXYZ(i, ...toVec3(lat, lng, 1.001));
      // Neighbours get different glass, and every lantern stands turned a little differently.
      this.look.setXYZW(i, 0, 0, i % GLASS.length, (i * 0.381966) % 1);
    });
    this.now = places.map(() => ({ size: 0, lit: 0, pool: 0 }));
    this.goal = places.map(() => ({ size: 0, lit: 0, pool: 0 }));
    this.flare = new Float32Array(count);
    this.uniforms = { uUp: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: sun }, uPixel: { value: 0.001 }, uTime: { value: 0 }, uFlicker: { value: still ? 0 : 1 } };
    const all = { iPlace: this.place, iLook: this.look }, glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.uniforms };
    this.add(discGeometry(), { iPlace: this.poolPlace, iLook: this.poolLook, iPool: this.pool }, new THREE.ShaderMaterial({ ...glow, vertexShader: POOL_VERTEX, fragmentShader: POOL_FRAGMENT }), 3);
    this.add(new THREE.PlaneGeometry(2, 2), all, new THREE.ShaderMaterial({ ...glow, vertexShader: HALO_VERTEX, fragmentShader: HALO_FRAGMENT }), 4);
    // Solid, but only what counts as transparent is drawn after the halos: the glass keeps its colours in front of them.
    this.add(fanousGeometry(), all, new THREE.ShaderMaterial({ transparent: true, vertexShader: BODY_VERTEX, fragmentShader: FANOUS_FRAGMENT, uniforms: this.uniforms }), 5);
  }

  /** Changes what a lantern is heading for. `atOnce` skips the way there. */
  set(index: number, goal: Partial<Target>, atOnce = this.still) {
    Object.assign(this.goal[index], goal);
    if (atOnce) Object.assign(this.now[index], this.goal[index]);
    if (goal.pool && !this.slots.has(index)) this.slots.set(index, this.slots.size % POOLS);
    this.moving = true;
  }
  light(index: number, goal: Partial<Target>) {
    this.set(index, { lit: 1, ...goal });
    if (!this.still) this.flare[index] = 1;
  }
  /** Height in pixels once it has stopped growing. */
  sizeOf(index: number) { return this.goal[index].size; }

  update(dt: number, time: number, camera: THREE.PerspectiveCamera, height: number) {
    this.uniforms.uUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    this.uniforms.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
    this.uniforms.uTime.value = time;
    if (!this.moving) return;
    this.moving = false;
    for (let i = 0; i < this.now.length; i++) {
      const now = this.now[i], goal = this.goal[i];
      if (now.size !== goal.size || now.lit !== goal.lit || now.pool !== goal.pool || this.flare[i] > 0) {
        now.size = near(damp(now.size, goal.size, goal.size > now.size ? 8 : 6, dt), goal.size, 0.05);
        now.lit = near(damp(now.lit, goal.lit, 5, dt), goal.lit, 0.004);
        now.pool = near(damp(now.pool, goal.pool, 3.2, dt), goal.pool, 0.004);
        this.flare[i] = near(damp(this.flare[i], 0, 2.6, dt), 0, 0.01);
        this.moving = true;
      }
      this.look.setX(i, now.size * (1 + this.flare[i] * now.lit * 0.16));
      this.look.setY(i, now.lit * (1 + this.flare[i] * 0.9));
    }
    for (const [i, slot] of this.slots) {
      this.poolPlace.setXYZ(slot, this.place.getX(i), this.place.getY(i), this.place.getZ(i));
      this.poolLook.setXYZW(slot, this.look.getX(i), this.look.getY(i), this.look.getZ(i), this.look.getW(i));
      this.pool.setX(slot, this.now[i].pool);
    }
    for (const attribute of [this.look, this.poolPlace, this.poolLook, this.pool]) attribute.needsUpdate = true;
  }

  private add(source: THREE.BufferGeometry, attributes: Record<string, THREE.InstancedBufferAttribute>, material: THREE.ShaderMaterial, order: number) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = source.index;
    for (const [name, attribute] of Object.entries({ ...source.attributes, ...attributes })) geometry.setAttribute(name, attribute);
    geometry.instanceCount = attributes.iPlace.count;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.group.add(mesh);
  }
}

const dynamic = (count: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
const near = (value: number, goal: number, by: number) => (Math.abs(value - goal) < by ? goal : value);
