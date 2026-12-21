import * as THREE from "three";
import { angleBetween, arcPoints, toVec3, type LatLng } from "./math";

const UP = new THREE.Vector3(0, 1, 0);
const lean = new THREE.Vector3();
const normal = new THREE.Vector3();
const turn = new THREE.Quaternion();

/** Stands an object upright on the globe at a coordinate. */
export function placeOnGlobe(object: THREE.Object3D, lat: number, lng: number, radius = 1) {
  const [x, y, z] = toVec3(lat, lng, 1);
  object.position.set(x * radius, y * radius, z * radius);
  object.quaternion.setFromUnitVectors(UP, object.position.clone().normalize());
}

const GLOW_VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

/** Flat ring that pulses outward on the ground. */
function pulseRing(color: THREE.ColorRepresentation) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 } },
      vertexShader: GLOW_VERTEX,
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
        void main() { float d = length(vUv - 0.5) * 2.0; float t = fract(uTime * 0.6);
          float ring = smoothstep(0.08, 0.0, abs(d - t)) * (1.0 - t); float core = smoothstep(0.22, 0.12, d); float edge = smoothstep(0.05, 0.0, abs(d - 0.3)) * 0.8;
          gl_FragColor = vec4(uColor, clamp(ring + core + edge, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.position.y = 0.02;
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Map pin that keeps its size on screen. Call update() every frame.
 * Unit: about one pin height; three draw calls.
 */
export class Pin {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly ring: ReturnType<typeof pulseRing>;
  private drop = 0;
  lat = 0;
  lng = 0;

  constructor(color: THREE.ColorRepresentation, private readonly size = 0.05, private readonly animate = true) {
    const paint = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.05 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), paint);
    head.position.y = 1.15;
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.012, 1, 8), new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.3, metalness: 0.4 }));
    needle.position.y = 0.5;
    this.body.add(head, needle);
    this.ring = pulseRing(color);
    this.group.add(this.body, this.ring);
    this.group.visible = false;
  }

  place(point: LatLng, dropIn = true) {
    this.lat = point.lat;
    this.lng = point.lng;
    placeOnGlobe(this.group, point.lat, point.lng, 1.0005);
    this.group.visible = true;
    this.drop = dropIn && this.animate ? 1 : 0;
  }
  hide() { this.group.visible = false; }

  update(dt: number, time: number, camera: THREE.Camera) {
    if (!this.group.visible) return;
    this.drop = Math.max(0, this.drop - dt * 3.4);
    // Falls, then squashes once.
    const fall = this.drop > 0.35 ? (this.drop - 0.35) / 0.65 : 0, settle = this.drop > 0 && this.drop <= 0.35 ? Math.sin((this.drop / 0.35) * Math.PI) : 0;
    this.body.position.y = fall * fall * 3;
    this.body.scale.set(1 + settle * 0.22, 1 - settle * 0.28, 1 + settle * 0.22);
    this.group.scale.setScalar(this.size * camera.position.distanceTo(this.group.position));
    // Leans towards the top of the screen, so the tip stays visible when seen from straight above.
    lean.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(0.85).add(normal.copy(UP).applyQuaternion(this.group.quaternion)).normalize();
    this.body.quaternion.setFromUnitVectors(UP, lean.applyQuaternion(turn.copy(this.group.quaternion).invert()));
    this.ring.material.uniforms.uTime.value = this.animate ? time : 0.5;
  }
}

/** Glowing great-circle arc that draws itself from start to end. One draw call. */
export class Arc {
  readonly mesh: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>;
  progress = 0;
  constructor(from: LatLng, to: LatLng, color: THREE.ColorRepresentation, width = 0.0042) {
    const a = toVec3(from.lat, from.lng), b = toVec3(to.lat, to.lng), angle = angleBetween(a, b);
    const curve = new THREE.CatmullRomCurve3(arcPoints(a, b, 48).map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    this.mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 72, 1, 6, false),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uColor: { value: new THREE.Color(color) }, uProgress: { value: 0 }, uTime: { value: 0 }, uWidth: { value: width }, uDashes: { value: Math.max(3, Math.round(angle * 16)) } },
        // Geometry radius is 1: subtracting the normal leaves the centre line, so the width can follow the camera.
        vertexShader: `uniform float uWidth; varying vec2 vUv;
          void main() { vUv = uv; vec3 center = position - normal; float d = length(cameraPosition - center);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(center + normal * uWidth * clamp(d, 0.15, 6.0) * 0.55, 1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform float uProgress, uTime, uDashes; varying vec2 vUv;
          void main() { if (vUv.x > uProgress) discard;
            float dash = smoothstep(0.25, 0.4, abs(fract(vUv.x * uDashes - uTime * 0.7) - 0.5) * 2.0);
            float head = smoothstep(uProgress - 0.07, uProgress, vUv.x) * step(uProgress, 0.999);
            vec3 color = mix(uColor * 0.75, uColor * 1.25 + 0.1, dash) + head;
            gl_FragColor = vec4(color, 0.55 + 0.45 * dash + head);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  update(time: number) {
    this.mesh.material.uniforms.uProgress.value = this.progress;
    this.mesh.material.uniforms.uTime.value = time;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Soft vertical light beam that marks a place from far away. */
export function createBeam(color: THREE.ColorRepresentation, radius: number, height: number) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.75, height, 20, 1, true).translate(0, height / 2, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 1 }, uTime: { value: 0 } },
      vertexShader: GLOW_VERTEX,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity, uTime; varying vec2 vUv;
        void main() { float fade = pow(1.0 - vUv.y, 1.6); float bands = 0.75 + 0.25 * sin(vUv.y * 26.0 - uTime * 5.0);
          gl_FragColor = vec4(uColor * fade * bands * uOpacity, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.renderOrder = 3;
  return mesh;
}

/** Key light from the camera side plus sky fill, for pins, planes and buildings. */
export function addLights(scene: THREE.Scene) {
  const sky = new THREE.HemisphereLight(0xdcebff, 0x30405c, 1.7), key = new THREE.DirectionalLight(0xfff3df, 2.1);
  scene.add(sky, key, key.target);
  return { sky, key };
}
