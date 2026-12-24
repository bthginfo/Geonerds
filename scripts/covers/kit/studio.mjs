import * as THREE from "three";
import { color } from "./color.mjs";

const TRIANGLE = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const VERTEX = "varying vec2 p; void main() { p = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
const pass = (uniforms, body) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: `varying vec2 p; ${body}`, depthTest: false, depthWrite: false });

const halton = (index, base) => { let result = 0, fraction = 1 / base; for (let i = index + 1; i > 0; i = Math.floor(i / base)) { result += (i % base) * fraction; fraction /= base; } return result; };
const unit = (values) => new THREE.Vector3(...values).normalize();
const around = (axis) => { const side = Math.abs(axis.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1); const u = side.cross(axis).normalize(); return [u, new THREE.Vector3().crossVectors(axis, u)]; };

/**
 * A photo studio for paper models. The picture is the mean of many exposures;
 * each one moves the key light a little and takes the sky from another
 * direction, which gives soft shadows and dark corners as on a real table.
 */
export function createStudio({ width, height, samples, shadow = 2048 }) {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, width / height, 0.5, 200);
  const look = {
    /** Direction to the key light (upper left), its share of light on flat paper, and how soft its shadows are. */
    key: { from: [-0.62, 0.72, 1.05], power: 0.74, soft: 0.075, tint: [0.99, 0.014, 80] },
    sky: { power: 0.33, tint: [0.97, 0.02, 250], axis: [0, 0, 1] },
    fill: 0.05,
    reach: 13, centre: [0, 0, 0],
    exposure: 1, vignette: 0.16, sweep: 0.08,
    aperture: 0, focus: [0, 0, 0], backdrop: [0.5, 0.1, 258],
  };
  const view = { tilt: 0, turn: 0, zoom: 1, at: [0, 0, 0], fov: 24, roll: 0, shift: [0, 0] };

  /** Straight down when tilt is 0; at 90 the camera looks along the table. The frame is 16 x 10 units at the target. */
  function placeCamera(lens = [0, 0]) {
    const distance = 5 / Math.tan((view.fov * Math.PI) / 360) / view.zoom, tilt = (view.tilt * Math.PI) / 180, turn = (view.turn * Math.PI) / 180, target = new THREE.Vector3(...view.at);
    const back = new THREE.Vector3(Math.sin(tilt) * Math.sin(turn), -Math.sin(tilt) * Math.cos(turn), Math.cos(tilt));
    const up = new THREE.Vector3(-Math.cos(tilt) * Math.sin(turn), Math.cos(tilt) * Math.cos(turn), Math.sin(tilt));
    const right = new THREE.Vector3().crossVectors(up, back);
    if (view.roll) { up.applyAxisAngle(back, (-view.roll * Math.PI) / 180); right.crossVectors(up, back); }
    camera.fov = view.fov;
    camera.up.copy(up);
    camera.position.copy(target).addScaledVector(back, distance).addScaledVector(right, lens[0]).addScaledVector(up, lens[1]);
    camera.lookAt(lens[0] || lens[1] ? new THREE.Vector3(...look.focus) : target);
    if (lens[0] || lens[1]) {
      // The point in focus must stay where it is in the frame.
      const still = camera.clone(); still.clearViewOffset(); still.position.copy(target).addScaledVector(back, distance); still.lookAt(target); still.updateMatrixWorld();
      const spot = new THREE.Vector3(...look.focus).project(still);
      camera.userData.nudge = [spot.x, spot.y];
    } else camera.userData.nudge = [0, 0];
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return { back, up, right, distance };
  }

  function light() {
    const lamp = new THREE.DirectionalLight(0xffffff, 1);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(shadow, shadow);
    lamp.shadow.bias = -0.00015;
    lamp.shadow.normalBias = 0.014;
    const box = lamp.shadow.camera;
    box.near = 1; box.far = 90;
    scene.add(lamp, lamp.target);
    return lamp;
  }
  const key = light(), sky = light(), fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 0);
  scene.add(fill);

  function aim(lamp, direction, share, axis, tint) {
    const middle = new THREE.Vector3(...look.centre), box = lamp.shadow.camera;
    box.left = box.bottom = -look.reach; box.right = box.top = look.reach;
    box.updateProjectionMatrix();
    lamp.target.position.copy(middle); lamp.target.updateMatrixWorld();
    lamp.position.copy(middle).addScaledVector(direction, 45);
    lamp.intensity = (share * Math.PI) / Math.max(0.2, direction.dot(axis));
    lamp.color.copy(color(tint));
  }

  function shoot() {
    const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 0 });
    let sum = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType, depthBuffer: false }), next = sum.clone();
    const mix = pass({ now: { value: target.texture }, before: { value: null }, weight: { value: 1 } }, "uniform sampler2D now, before; uniform float weight; void main() { vec3 c = min(texture2D(now, p).rgb, vec3(12.)); gl_FragColor = vec4(mix(texture2D(before, p).rgb, c, weight), 1.); }");
    const finish = pass({ sum: { value: null }, exposure: { value: look.exposure }, vignette: { value: look.vignette }, sweep: { value: look.sweep } }, `
      uniform sampler2D sum; uniform float exposure, vignette, sweep;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 q = p - .5;
        vec3 c = texture2D(sum, p).rgb * exposure * (1. + sweep * (q.y - q.x) * 1.4) * (1. - vignette * smoothstep(.1, .75, length(q * vec2(1., .82))));
        c = mix(c, .82 + .18 * (1. - exp(-(c - .82) / .18)), step(.82, c));
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
      }`);
    const quad = new THREE.Mesh(TRIANGLE, mix), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), screen = new THREE.Scene();
    quad.frustumCulled = false; screen.add(quad);

    const axis = unit(look.sky.axis), [skyU, skyV] = around(axis), keyAxis = unit(look.key.from), [keyU, keyV] = around(keyAxis);
    if (!scene.background) scene.background = color(look.backdrop);
    fill.color.copy(color([0.95, 0.02, 90])); fill.groundColor.copy(color(look.backdrop)); fill.position.copy(axis); fill.intensity = look.fill * Math.PI;

    for (let i = 0; i < samples; i++) {
      const skyRadius = Math.sqrt((i + 0.5) / samples) * 0.985, skyAngle = Math.PI * 2 * halton(i, 2);
      const direction = new THREE.Vector3().addScaledVector(skyU, skyRadius * Math.cos(skyAngle)).addScaledVector(skyV, skyRadius * Math.sin(skyAngle)).addScaledVector(axis, Math.sqrt(1 - skyRadius ** 2));
      aim(sky, direction, look.sky.power, axis, look.sky.tint);
      const keyRadius = Math.sqrt(halton(i, 3)) * look.key.soft, keyAngle = Math.PI * 2 * halton(i, 5);
      aim(key, keyAxis.clone().addScaledVector(keyU, keyRadius * Math.cos(keyAngle)).addScaledVector(keyV, keyRadius * Math.sin(keyAngle)).normalize(), look.key.power, axis.dot(keyAxis) > 0.2 ? axis : keyAxis, look.key.tint);
      const lensRadius = Math.sqrt(halton(i, 7)) * look.aperture, lensAngle = Math.PI * 2 * halton(i, 11);
      placeCamera(look.aperture ? [lensRadius * Math.cos(lensAngle), lensRadius * Math.sin(lensAngle)] : [0, 0]);
      const [nudgeX, nudgeY] = camera.userData.nudge;
      camera.setViewOffset(width, height, halton(i, 13) - 0.5 - (nudgeX * width) / 2 - view.shift[0] * width / 16, halton(i, 17) - 0.5 + (nudgeY * height) / 2 + view.shift[1] * height / 10, width, height);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      quad.material = mix; mix.uniforms.before.value = sum.texture; mix.uniforms.weight.value = 1 / (i + 1);
      renderer.setRenderTarget(next);
      renderer.render(screen, flat);
      [sum, next] = [next, sum];
    }
    renderer.setRenderTarget(null);
    quad.material = finish; finish.uniforms.sum.value = sum.texture;
    renderer.render(screen, flat);
    camera.clearViewOffset(); placeCamera();
    camera.setViewOffset(width, height, -view.shift[0] * width / 16, view.shift[1] * height / 10, width, height);
    camera.updateMatrixWorld();
    return canvas;
  }

  /** Where a point of the scene ends up in the picture, in pixels. */
  const project = (point) => { const spot = new THREE.Vector3(...point).project(camera); return [((spot.x + 1) / 2) * width, ((1 - spot.y) / 2) * height]; };

  return { renderer, scene, camera, look, view, shoot, project, placeCamera };
}

/** Soft boxes and a coloured room for shiny things to reflect. */
export function createRoom(renderer, hue, { strength = 1, dark = false } = {}) {
  const room = new THREE.Scene(), generator = new THREE.PMREMGenerator(renderer);
  const wall = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { top: { value: color(dark ? [0.42, 0.09, hue] : [0.9, 0.04, hue]) }, bottom: { value: color(dark ? [0.12, 0.05, hue] : [0.45, 0.09, hue]) }, strength: { value: strength } },
    vertexShader: "varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec3 d; uniform vec3 top, bottom; uniform float strength; void main() { gl_FragColor = vec4(mix(bottom, top, smoothstep(-.6, .9, d.z + d.y * .35)) * strength * .8, 1.); }",
  }));
  room.add(wall);
  for (const [at, size, power] of [[[-8, 8, 12], [9, 7], 9], [[10, 2, 7], [3, 9], 2.2], [[0, -11, 6], [12, 2], 1.2]]) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power).multiplyScalar(strength), side: THREE.DoubleSide }));
    lamp.position.set(...at); lamp.lookAt(0, 0, 0); room.add(lamp);
  }
  const map = generator.fromScene(room, 0.02, 0.1, 60).texture;
  generator.dispose();
  return map;
}
