import * as THREE from "three";
import { toVec3, type LatLng } from "@/components/globe/math";
import type { Stage } from "@/components/globe/stage";
import { sunFor, type WhiteGlobe } from "./globe";
import { GRAINS, NOISE, SKY } from "./glsl";
import { PICTURE } from "./picture";
import { POWDERS } from "./powders";

/** Renders what the picture to keep is made of: the painted globe on its own, and the clouds of powder behind it. */

const RAD = Math.PI / 180, FOV = 40;
/** Distance of the camera at which the whole ball fits with a small margin. */
const FAR = 1.03 / Math.sin((FOV / 2) * RAD);
/** Radius of the ball as a share of the width of its square picture. */
export const BALL = Math.tan(Math.asin(1 / FAR)) / Math.tan((FOV / 2) * RAD) / 2;

/** Borrows the renderer for a picture of any size and gives it back as it was. The caller draws the next frame. */
function photograph({ renderer, width, height }: Stage, wide: number, high: number, draw: () => void): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d"), ratio = renderer.getPixelRatio();
  if (!context) return null;
  canvas.width = wide;
  canvas.height = high;
  renderer.setPixelRatio(1);
  renderer.setSize(wide, high, false);
  draw();
  context.drawImage(renderer.domElement, 0, 0);
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  return canvas;
}

/** The globe as a square picture, seen from above a place. `aside` stays out of it. */
export function globePicture(stage: Stage, globe: WhiteGlobe, facing: LatLng, aside: THREE.Object3D[]): HTMLCanvasElement | null {
  const size = Math.round((PICTURE.radius / BALL) * 1.25), view = new THREE.PerspectiveCamera(FOV, 1, 0.01, 60), shown = aside.map((mesh) => mesh.visible);
  view.position.set(...toVec3(facing.lat, facing.lng, FAR));
  view.lookAt(0, 0, 0);
  view.updateMatrixWorld();
  for (const mesh of aside) mesh.visible = false;
  sunFor(view, globe.sun.value);
  globe.update(0, { pixel: ((2 * Math.tan((FOV / 2) * RAD)) / size) * 2, ratio: 2, distance: FAR });
  const canvas = photograph(stage, size, size, () => stage.renderer.render(stage.scene, view));
  aside.forEach((mesh, i) => { mesh.visible = shown[i]; });
  return canvas;
}

/** Seven clouds around the globe on the evening sky. Every grain keeps the pure colour of one powder: thin yellow over violet would be brown. */
const FRAGMENT = /* glsl */ `
  ${SKY} ${NOISE} ${GRAINS}
  const float TURN = 6.2831853;
  varying vec2 vAt;
  uniform sampler2D uRing;
  uniform vec2 uSize;
  uniform vec3 uBall;
  uniform float uSeed;
  void main() {
    vec2 p = (vec2(vAt.x, 1.0 - vAt.y) * uSize - uBall.xy) / uBall.z;
    float share[${POWDERS}], sum = 0.0, rest = 1.0;
    for (int i = 0; i < ${POWDERS}; i++) {
      float n = float(i), a = TURN * (n + uSeed * 7.0 + 0.3 * sin(n * 2.4 + uSeed * 20.0)) / ${POWDERS}.0, wide = 0.46 + 0.2 * fract(n * 0.618 + uSeed);
      vec2 q = (p - vec2(cos(a), sin(a)) * (0.96 + 0.1 * fract(n * 0.37 + uSeed))) / wide;
      float lumps = noise(vec3(q * 1.7, n * 5.0 + uSeed * 10.0)) * 0.55 + noise(vec3(q * 4.6, n * 3.0 + 40.0)) * 0.3 + noise(vec3(q * 10.0, n + 80.0)) * 0.15;
      float cloud = smoothstep(1.12, 0.12, length(q) / (0.35 + 1.05 * lumps));
      share[i] = cloud * cloud; sum += share[i]; rest *= 1.0 - cloud;
    }
    vec4 g = grains(vec3(p, uSeed * 9.0), 2.6 / uBall.z);
    float at = g.y * sum, powder = 0.0;
    for (int i = 0; i < ${POWDERS}; i++) { at -= share[i]; if (at <= 0.0) { powder = float(i); break; } }
    // Lumps that flew on, fewer the further out. Their grid stands askew and they come in swarms, so that no rows show.
    vec2 grid = mat2(0.819, 0.574, -0.574, 0.819) * p * 17.0 + 60.0, cell = floor(grid), off = 0.16 + 0.68 * vec2(hash(vec3(cell, 7.0)), hash(vec3(cell, 11.0)));
    float far = length(p), swarm = smoothstep(0.3, 0.75, noise(vec3(p * 2.6, 30.0 + uSeed)));
    float size = 0.035 + 0.12 * pow(hash(vec3(cell, 19.0)), 2.5), loose = step(hash(vec3(cell, 3.0)), (0.12 + 0.62 * swarm) * smoothstep(1.95, 1.05, far)) * smoothstep(size + 0.03, size - 0.02, length(fract(grid) - off));
    float thick = 1.0 - rest, least = 0.1 + g.x * 0.72 + g.w * g.w * 0.12, cover = max(smoothstep(least, least + 0.12, thick), loose);
    if (loose > 0.5 && thick < 0.3) powder = floor(mod((atan(p.y, p.x) / TURN - uSeed) * ${POWDERS}.0 + hash(vec3(cell, 23.0)) * 1.4 - 0.2, ${POWDERS}.0));
    float light = 0.72 + 0.5 * (noise(vec3(p * 5.0, 4.0)) * 0.6 + noise(vec3(p * 13.0, 9.0)) * 0.4) + 0.12 * (g.z - 0.5);
    vec3 pigment = textureLod(uRing, vec2(powder / ${POWDERS}.0 + (g.z - 0.5) * 0.02, 0.5), 0.0).rgb * light;
    gl_FragColor = vec4(mix(sky(vAt), linearToOutputTexel(vec4(min(pigment, 1.0), 1.0)).rgb, cover), 1.0);
  }`;

export function backdrop(stage: Stage, ring: THREE.Texture, seed: number): HTMLCanvasElement | null {
  const { width, height, x, y, radius } = PICTURE, scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uRing: { value: ring }, uSize: { value: new THREE.Vector2(width, height) }, uBall: { value: new THREE.Vector3(x, y, radius) }, uSeed: { value: seed } },
    vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: FRAGMENT,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const canvas = photograph(stage, width, height, () => stage.renderer.render(scene, new THREE.Camera()));
  mesh.geometry.dispose();
  mesh.material.dispose();
  return canvas;
}
