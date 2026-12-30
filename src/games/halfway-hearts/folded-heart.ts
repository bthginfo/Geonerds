import * as THREE from "three";
import { toVec3, type LatLng } from "@/components/globe/math";
import { heartEdge, NOTCH } from "./heart-shape";
import type { Front, Meeting } from "./meeting";
import { PAPER } from "./paper";
import type { PaperShared } from "./paper-earth";

/** Height on the screen in CSS pixels. */
export const HEART_SIZE = 46;

/** Glossy card with a fold down the middle; the light sits at the viewer's upper left. */
const VERTEX = /* glsl */ `
varying vec3 vNormalView, vView, vLocal;
void main() {
  vLocal = position;
  vNormalView = normalize(normalMatrix * normal);
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor, uDeep, uShine;
uniform float uGloss;
varying vec3 vNormalView, vView, vLocal;
void main() {
  vec3 n = normalize(vNormalView), view = normalize(-vView), light = normalize(vec3(-0.62, 0.72, 0.62));
  float lit = dot(n, light);
  vec3 color = mix(uDeep, uColor, smoothstep(-0.15, 0.85, lit));
  float gleam = pow(max(dot(n, normalize(light + view)), 0.0), 26.0);
  color = mix(color, uShine, gleam * uGloss);
  color += uShine * pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.1 * uGloss;
  color *= 1.0 - 0.28 * smoothstep(0.028, 0.0, abs(vLocal.x)) * step(vLocal.y, ${NOTCH.toFixed(3)});
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

/** Two halves that meet in a ridge; each is a little domed, so that the gloss has a shape. */
export function heartGeometry(grow: number, back: number): THREE.BufferGeometry {
  const ROWS = 40, COLS = 8, position: number[] = [], index: number[] = [];
  const centre = [0, 0.56];
  for (const side of [1, -1]) {
    const start = position.length / 3;
    for (let i = 0; i <= ROWS; i++) {
      const u = i / ROWS, [ex, ey] = heartEdge(u), fold = NOTCH * u ** 0.8;
      for (let j = 0; j <= COLS; j++) {
        const s = j / COLS, x = ex * s, y = fold + (ey - fold) * s;
        const z = 0.16 - x * 0.5 + 0.075 * Math.sin(Math.PI * Math.min(1, s * 0.96)) * Math.sin(Math.PI * Math.min(1, u * 1.02)) - back;
        position.push((centre[0] + (x - centre[0]) * grow) * side, centre[1] + (y - centre[1]) * grow, z);
        if (i && j) { const a = start + i * (COLS + 1) + j, b = a - 1, c = a - COLS - 1, d = c - 1; index.push(...(side > 0 ? [d, c, a, d, a, b] : [d, a, c, d, b, a])); }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const card = (color: string, deep: string, shine: string, gloss: number) => new THREE.ShaderMaterial({
  vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
  uniforms: { uColor: { value: new THREE.Color(color) }, uDeep: { value: new THREE.Color(deep) }, uShine: { value: new THREE.Color(shine) }, uGloss: { value: gloss } },
});

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** The player's heart. It always faces the viewer and stands with its tip on the chosen point. */
export class FoldedHeart {
  readonly group = new THREE.Group();
  private readonly card = new THREE.Group();
  private readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private point: LatLng | null = null;
  private age = 9;
  /** Gentle heartbeat while the player still thinks. */
  beating = false;
  /** Set for one strong beat, when it stands in the middle. */
  private joy = 0;
  /** Hangs its head when the birds met somewhere else. */
  drooping = false;
  private droop = 0;

  constructor(private readonly shared: PaperShared) {
    const back = new THREE.Mesh(heartGeometry(1.13, 0.05), card(PAPER.white, PAPER.shade, PAPER.white, 0.25));
    const front = new THREE.Mesh(heartGeometry(1, 0), card(PAPER.heart, PAPER.heartDeep, "#ffdfe3", 0.9));
    this.card.add(back, front);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uOpacity: { value: 0.5 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float uOpacity; varying vec2 vUv; void main() { gl_FragColor = vec4(0.2, 0.01, 0.06, uOpacity * smoothstep(1.0, 0.0, length(vUv))); }",
    }));
    this.shadow.renderOrder = 4;
    this.card.children.forEach((mesh) => { mesh.renderOrder = 7; });
    this.group.add(this.card, this.shadow);
    this.group.visible = false;
  }

  get at() { return this.point; }

  place(point: LatLng, animate: boolean) {
    this.point = point;
    this.age = animate ? 0 : 9;
    this.joy = this.droop = 0;
    this.drooping = false;
  }

  hide() { this.point = null; this.group.visible = false; this.beating = this.drooping = false; }

  rejoice() { this.joy = 1; }

  /**
   * `front` brings a point of the globe before everything else without moving it on the screen,
   * so that the card is never cut by the ground. `held` is where the two birds hold it.
   */
  update(dt: number, time: number, camera: THREE.Camera, front: Front, held: ReturnType<Meeting["hold"]>) {
    if (!this.point) return;
    this.age += dt;
    const place = front(toVec3(this.point.lat, this.point.lng, 1.004)), size = HEART_SIZE * this.shared.uPixel.value * place.scale * (held?.grow ?? 1);
    // Falls, squashes, springs back.
    const t = this.age, fall = Math.min(1, t / 0.2), drop = (1 - fall * fall) * 0.95;
    const after = Math.max(0, t - 0.2), spring = after > 0 ? Math.exp(-after * 9) * Math.sin(after * 26) : 0;
    this.joy = Math.max(0, this.joy - dt / 0.8);
    this.droop += ((this.drooping ? 1 : 0) - this.droop) * (1 - Math.exp(-7 * dt));
    const beat = this.beating && t > 1 ? 0.05 * pulse(time / 1.5) : 0, cheer = this.joy > 0 ? 0.24 * Math.sin((1 - this.joy) * Math.PI) ** 2 : 0;
    const grow = (0.7 + 0.3 * easeOut(fall)) * (1 + beat + cheer) * (1 - 0.28 * this.droop);
    this.group.visible = !(held ?? place).hidden;
    this.group.position.set(...(held?.at ?? place.at));
    this.group.quaternion.copy(camera.quaternion);
    this.card.position.set(0, drop * size, size * 0.12);
    this.card.scale.set(size * grow * (1 + spring * 0.2), size * grow * (1 - spring * 0.24), size * grow);
    this.card.rotation.set(0, spring * 0.5, spring * 0.16 - this.droop * 0.3);
    const near = 1 - drop * 0.6;
    this.shadow.visible = !held || held.grow < 1.02;
    this.shadow.position.set(size * 0.17, -size * 0.045, size * 0.004);
    this.shadow.rotation.set(0, 0, -0.28);
    this.shadow.scale.set(size * 0.82 * near, size * 0.26 * near, 1);
    this.shadow.material.uniforms.uOpacity.value = 0.52 * near;
  }
}

/** Two quick beats, then a pause. */
function pulse(t: number): number {
  const p = t - Math.floor(t);
  return Math.max(0, Math.sin(Math.min(1, p / 0.18) * Math.PI)) + 0.6 * Math.max(0, Math.sin(Math.min(1, Math.max(0, (p - 0.2) / 0.2)) * Math.PI));
}
