import * as THREE from "three";
import { SUNSET_ALTITUDE } from "./sun";

/** Degrees the glow reaches into the day and into the night. */
const DAY = 5.5, NIGHT = 9;

const VERTEX = /* glsl */ `
uniform vec3 uSun;
varying float vOff, vAlong;
void main() {
  // position.x runs along the line from the northern to the southern end, position.y across it.
  float around = position.x * 3.14159265, off = mix(${(-DAY).toFixed(2)}, ${NIGHT.toFixed(2)}, position.y);
  float down = radians(${(90 - SUNSET_ALTITUDE).toFixed(3)} + off);
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), uSun)), north = cross(uSun, east);
  vec3 ground = uSun * cos(down) + (north * cos(around) + east * sin(around)) * sin(down);
  vOff = off;
  vAlong = sin(around);
  gl_Position = projectionMatrix * viewMatrix * vec4(ground * 1.0036, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform float uHeat;
varying float vOff, vAlong;
void main() {
  float ends = smoothstep(0.02, 0.4, vAlong), pixel = max(fwidth(vOff), 1e-4);
  float core = 1.0 - smoothstep(0.7, 1.9 + uHeat * 1.3, abs(vOff) / pixel);
  float glow = vOff < 0.0 ? pow(1.0 + vOff / ${DAY.toFixed(1)}, 2.2) * 0.5 : pow(1.0 - vOff / ${NIGHT.toFixed(1)}, 2.6) * 0.62;
  vec3 warm = mix(vec3(1.0, 0.3, 0.09), vec3(1.0, 0.52, 0.17), exp(-abs(vOff) * 0.7));
  vec3 color = mix(warm, vec3(1.0, 0.84, 0.52), core);
  gl_FragColor = vec4(color, max(core, glow * (1.0 + uHeat * 0.5)) * ends);
  #include <colorspace_fragment>
}`;

/** The evening half of the line where the sun is setting: a thin warm band around half the Earth. */
export class SunsetLine {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(sun: THREE.Vector3) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 96, 10).translate(0.5, 0.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSun: { value: sun }, uHeat: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  /** 0 = calm, 1 = about to reach the city. */
  set heat(value: number) { this.mesh.material.uniforms.uHeat.value = value; }
}
