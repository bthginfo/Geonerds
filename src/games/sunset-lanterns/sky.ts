import * as THREE from "three";

/** The night around the globe: deep blue above, teal towards the horizon. */
export const SKY = { top: "#07101f", bottom: "#0b2a33" };

export function skyMesh() {
  const color = (hex: string) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uTop: { value: color(SKY.top) }, uBottom: { value: color(SKY.bottom) } },
    vertexShader: "varying float vY; void main() { vY = position.y * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }",
    // A trace of noise keeps the long gradient free of steps.
    fragmentShader: `uniform vec3 uTop, uBottom; varying float vY;
      void main() { float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor = vec4(mix(uBottom, uTop, smoothstep(0.0, 0.85, vY)) + noise * 0.004, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/** A young moon, lit from the side of the sun, always at the same place on screen. */
export class Crescent {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      // Far away, so that the Earth covers it.
      transparent: true, depthWrite: false, uniforms: { uAt: { value: new THREE.Vector4() } },
      vertexShader: "uniform vec4 uAt; varying vec2 vAt; void main() { vAt = position.xy * 1.9; gl_Position = vec4(uAt.xy + position.xy * uAt.zw * 1.9, 0.9998, 1.0); }",
      fragmentShader: `varying vec2 vAt;
        void main() {
          vec2 at = mat2(0.88, 0.47, -0.47, 0.88) * vAt; float r = length(at), w = fwidth(r);
          float disc = 1.0 - smoothstep(1.0 - w, 1.0 + w, r), bite = smoothstep(1.02 - w * 1.5, 1.02 + w * 1.5, length(at - vec2(0.34, 0.0)) / 0.93);
          float lit = disc * bite, halo = pow(max(1.0 - r / 1.9, 0.0), 2.5) * 0.16;
          vec3 color = mix(vec3(0.55, 0.75, 0.86), vec3(1.0, 0.95, 0.8), lit);
          gl_FragColor = vec4(color, max(lit, halo) + disc * 0.05);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -8;
  }
  /** Centre and radius in pixels of a picture of the given size. */
  place(x: number, y: number, radius: number, width: number, height: number) {
    (this.mesh.material.uniforms.uAt.value as THREE.Vector4).set((x / width) * 2 - 1, 1 - (y / height) * 2, (radius / width) * 2, (radius / height) * 2);
  }
}
