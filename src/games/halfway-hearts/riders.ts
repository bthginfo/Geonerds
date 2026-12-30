import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cross, normalize, type Vec3 } from "@/components/globe/math";
import { facetMaterial } from "./facets";
import type { PaperShared } from "./paper-earth";

/** Height of somebody standing at a pole, in pixels. */
const RIDER_SIZE = 58;

type Triple = [number, number, number];
interface Part { shape: "ball" | "cone" | "wing" | "bead"; at: Triple; size: Triple; turn?: Triple }

/** Figures are about one unit tall, stand on the origin and look towards +z. */
const BEAR: Record<string, Part[]> = {
  "#fff6ea": [
    { shape: "ball", at: [0, 0.3, 0], size: [0.29, 0.33, 0.27] },
    { shape: "ball", at: [0, 0.74, 0.05], size: [0.23, 0.2, 0.21] },
    { shape: "ball", at: [-0.17, 0.92, 0.02], size: [0.075, 0.075, 0.05] }, { shape: "ball", at: [0.17, 0.92, 0.02], size: [0.075, 0.075, 0.05] },
    { shape: "ball", at: [0, 0.68, 0.24], size: [0.12, 0.09, 0.11] },
    { shape: "ball", at: [-0.18, 0.07, 0.2], size: [0.12, 0.09, 0.15] }, { shape: "ball", at: [0.18, 0.07, 0.2], size: [0.12, 0.09, 0.15] },
    { shape: "ball", at: [-0.26, 0.36, 0.13], size: [0.09, 0.19, 0.1], turn: [0.5, 0, 0.3] }, { shape: "ball", at: [0.26, 0.36, 0.13], size: [0.09, 0.19, 0.1], turn: [0.5, 0, -0.3] },
  ],
  "#3a1026": [{ shape: "bead", at: [0, 0.72, 0.35], size: [0.05, 0.036, 0.03] }, { shape: "bead", at: [-0.09, 0.8, 0.235], size: [0.028, 0.034, 0.02] }, { shape: "bead", at: [0.09, 0.8, 0.235], size: [0.028, 0.034, 0.02] }],
};
const PENGUIN: Record<string, Part[]> = {
  "#4a1b45": [
    { shape: "ball", at: [0, 0.42, 0], size: [0.27, 0.43, 0.24] },
    { shape: "ball", at: [0, 0.84, 0.02], size: [0.19, 0.18, 0.18] },
    { shape: "wing", at: [-0.26, 0.5, 0], size: [0.12, 0.34, 0.12], turn: [0, 0, -0.38] }, { shape: "wing", at: [0.26, 0.5, 0], size: [0.12, 0.34, 0.12], turn: [0, 0, 0.38] },
  ],
  "#fff6ea": [
    { shape: "ball", at: [0, 0.4, 0.07], size: [0.2, 0.36, 0.205] },
    { shape: "ball", at: [-0.075, 0.86, 0.1], size: [0.085, 0.095, 0.11] }, { shape: "ball", at: [0.075, 0.86, 0.1], size: [0.085, 0.095, 0.11] },
  ],
  "#eaa23c": [
    { shape: "cone", at: [0, 0.81, 0.25], size: [0.06, 0.15, 0.05], turn: [Math.PI / 2, 0, 0] },
    { shape: "ball", at: [-0.1, 0.02, 0.13], size: [0.09, 0.035, 0.13] }, { shape: "ball", at: [0.1, 0.02, 0.13], size: [0.09, 0.035, 0.13] },
  ],
  "#2a0c1f": [{ shape: "bead", at: [-0.075, 0.875, 0.2], size: [0.026, 0.032, 0.02] }, { shape: "bead", at: [0.075, 0.875, 0.2], size: [0.026, 0.032, 0.02] }],
};

function geometryOf(part: Part): THREE.BufferGeometry {
  const shape = part.shape === "cone" ? new THREE.ConeGeometry(1, 1, 5) : part.shape === "wing" ? new THREE.OctahedronGeometry(1) : new THREE.IcosahedronGeometry(1, part.shape === "ball" ? 1 : 0);
  const plain = shape.index ? shape.toNonIndexed() : shape;
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...part.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.turn ?? [0, 0, 0]))), new THREE.Vector3(...part.size));
  return plain.applyMatrix4(matrix);
}

const basis = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

/** The polar bear and the penguin of the last round, folded like everything else. */
export class Rider {
  readonly group = new THREE.Group();
  private riding = false;
  private age = 0;

  constructor(kind: "bear" | "penguin", private readonly pole: Vec3, private readonly shared: PaperShared, private readonly greets: number) {
    for (const [color, parts] of Object.entries(kind === "bear" ? BEAR : PENGUIN)) {
      const mesh = new THREE.Mesh(mergeGeometries(parts.map(geometryOf)), facetMaterial(color));
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      this.group.add(mesh);
    }
  }

  /** From now on it sits on the back of a bird. */
  ride(saddle: THREE.Group) {
    this.riding = true;
    saddle.add(this.group);
    this.group.position.set(-0.02, 0.06, 0);
    this.group.rotation.set(0, Math.PI / 2, 0);
    this.group.scale.setScalar(0.74);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.children.forEach((child) => { const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>; mesh.geometry.dispose(); mesh.material.dispose(); });
  }

  /** At home it stands upright on its pole, looks at the viewer and says hello with two hops. */
  update(dt: number, camera: THREE.Camera) {
    if (this.riding) return;
    this.age += dt;
    const up = normalize(this.pole), c = camera.position, along = up[0] * c.x + up[1] * c.y + up[2] * c.z;
    const front = normalize([c.x - up[0] * along, c.y - up[1] * along, c.z - up[2] * along]), side = cross(up, front);
    basis.makeBasis(X.set(...side), Y.set(...up), Z.set(...front));
    this.group.quaternion.setFromRotationMatrix(basis);
    const size = RIDER_SIZE * this.shared.uPixel.value, t = this.age - this.greets, hop = t > 0 && t < 0.72 ? Math.abs(Math.sin((t / 0.36) * Math.PI)) * 0.22 : 0;
    this.group.position.set(...(up.map((v) => v * (0.995 + hop * size)) as Vec3));
    this.group.scale.setScalar(size);
  }
}
