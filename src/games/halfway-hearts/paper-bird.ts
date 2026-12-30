import * as THREE from "three";
import { cross, normalize, type Vec3 } from "@/components/globe/math";
import { FACETS } from "./facets";
import type { PaperShared } from "./paper-earth";

/** Length from beak to tail in CSS pixels. */
export const BIRD_SIZE = 56;

/** Where the inner half of the wing ends. */
export const ELBOW = 0.32;

const VERTEX = /* glsl */ `
attribute float aWing;
uniform float uFlap, uSpread;
varying vec3 vView;
void main() {
  vec3 p = position;
  if (aWing != 0.0) {
    float reach = abs(aWing), inner = min(reach, ${ELBOW.toFixed(2)}), outer = reach - inner;
    float a = mix(1.25, uFlap, uSpread), b = mix(1.45, uFlap * 0.55 - 0.18, uSpread);
    p.z += sign(aWing) * (cos(a) * inner + cos(b) * outer);
    p.y += sin(a) * inner + sin(b) * outer;
  }
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

/** Beak at +x, back at +y. Wing corners carry their distance from the root in the fourth value. */
export function birdGeometry(): THREE.BufferGeometry {
  type Corner = [number, number, number, number?];
  const beak: Corner = [0.6, 0.17, 0], brow: Corner = [0.44, 0.27, 0], throat: Corner = [0.4, 0.1, 0];
  const nape: Corner = [0.19, 0.11, 0], breast: Corner = [0.2, -0.12, 0], rump: Corner = [-0.32, 0.05, 0];
  const tris: Corner[][] = [];
  for (const s of [1, -1]) {
    const flank: Corner = [0.02, -0.02, 0.12 * s], cheek: Corner = [0.41, 0.18, 0.065 * s];
    tris.push([beak, brow, cheek], [beak, cheek, throat], [brow, nape, cheek], [cheek, nape, flank], [cheek, flank, breast], [cheek, breast, throat]);
    tris.push([nape, rump, flank], [breast, flank, rump]);
    // The tail is a split fan.
    tris.push([[-0.2, 0.06, 0], [-0.64, 0.2, 0.03 * s], [-0.54, 0.1, 0.2 * s]]);
    const front: Corner = [0.24, 0.06, 0.03 * s], rear: Corner = [-0.2, 0.05, 0.03 * s];
    const frontElbow: Corner = [0.2, 0.06, 0.03 * s, ELBOW * s], rearElbow: Corner = [-0.28, 0.05, 0.03 * s, ELBOW * 0.9 * s], tip: Corner = [-0.16, 0.05, 0.03 * s, 0.8 * s], mid: Corner = [0.04, 0.05, 0.03 * s, 0.56 * s];
    tris.push([front, frontElbow, rear], [frontElbow, rearElbow, rear], [frontElbow, mid, rearElbow], [mid, tip, rearElbow]);
  }
  const position: number[] = [], wing: number[] = [];
  for (const tri of tris) for (const [x, y, z, w = 0] of tri) { position.push(x, y, z); wing.push(w); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aWing", new THREE.Float32BufferAttribute(wing, 1));
  return geometry;
}

const basis = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

export class PaperBird {
  readonly group = new THREE.Group();
  /** Somebody may sit on its back. */
  readonly saddle = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private phase = 0;
  /** 0 folded, 1 in full flight. */
  spread = 1;
  /** Beats per second. */
  tempo = 3.6;

  constructor(color: string, inside: string, private readonly shared: PaperShared, private readonly size = BIRD_SIZE) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FACETS, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uInside: { value: new THREE.Color(inside) }, uFlap: { value: 0.3 }, uSpread: { value: 1 } },
    });
    this.mesh = new THREE.Mesh(birdGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.group.add(this.mesh, this.saddle);
    this.group.visible = false;
  }

  /**
   * Puts the bird somewhere: where it is, where it flies and who looks at it. It rolls a
   * little towards the viewer, so that beak, back and both wings can be told apart.
   */
  pose(at: Vec3, forward: Vec3, camera: THREE.Camera, scale = 1, lean = 0.75) {
    const e = camera.matrixWorld.elements, up: Vec3 = [e[4], e[5], e[6]];
    const back = normalize([camera.position.x - at[0], camera.position.y - at[1], camera.position.z - at[2]]), f = normalize(forward);
    const k = up[0] * f[0] + up[1] * f[1] + up[2] * f[2];
    const roof: Vec3 = [0, 1, 2].map((i) => back[i] * 0.72 + (up[i] - f[i] * k) * lean) as Vec3;
    const side = normalize(cross(f, roof)), top = cross(side, f);
    basis.makeBasis(X.set(...f), Y.set(...top), Z.set(...side));
    this.group.quaternion.setFromRotationMatrix(basis);
    this.group.position.set(...at);
    this.group.scale.setScalar(this.size * this.shared.uPixel.value * scale);
    this.group.visible = scale > 0.02;
  }

  dispose() {
    this.group.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }

  update(dt: number) {
    this.phase += dt * this.tempo;
    this.material.uniforms.uSpread.value = this.spread;
    // Down strokes are quicker than up strokes.
    const p = this.phase % 1, wave = Math.cos(2 * Math.PI * (p < 0.42 ? p / 0.84 : 0.5 + (p - 0.42) / 1.16));
    this.material.uniforms.uFlap.value = 0.22 + wave * 0.72;
  }
}
