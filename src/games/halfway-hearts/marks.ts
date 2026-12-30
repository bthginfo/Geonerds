import * as THREE from "three";
import { toVec3, type LatLng } from "@/components/globe/math";
import { PAPER } from "./paper";
import type { PaperShared } from "./paper-earth";

/** Diameter in pixels, with the white rim. */
const MARK_SIZE = 17;

/** A round sticker on a city. It lies flat on the paper, so it narrows towards the edge of the globe like everything printed there. */
export class Mark {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private age = 0;

  constructor(at: LatLng, color: string, private readonly shared: PaperShared, private readonly animate: boolean, private readonly size = MARK_SIZE) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(color) }, uRim: { value: new THREE.Color(PAPER.white) } },
      vertexShader: "varying vec2 vPlace; void main() { vPlace = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 uColor, uRim; varying vec2 vPlace;
        void main() {
          float r = length(vPlace), w = fwidth(r), disc = smoothstep(1.0 + w * 0.7, 1.0 - w * 0.7, r);
          float shade = 0.36 * smoothstep(1.3, 0.8, length(vPlace - vec2(0.1, -0.14)));
          float alpha = disc + shade * (1.0 - disc);
          vec3 color = mix(uRim, uColor, smoothstep(0.62 + w, 0.62 - w, r));
          gl_FragColor = vec4(mix(vec3(0.2, 0.01, 0.06), color, disc / max(alpha, 0.001)), alpha);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.set(...toVec3(at.lat, at.lng, 1.002));
    this.mesh.lookAt(...toVec3(at.lat, at.lng, 2));
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
  }

  update(dt: number) {
    this.age += dt;
    const t = this.animate ? Math.min(1, this.age / 0.28) : 1, grow = t + 0.35 * Math.sin(Math.PI * t) * (1 - t);
    this.mesh.scale.setScalar(Math.max(1e-4, (this.size / 2) * this.shared.uPixel.value * grow));
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
