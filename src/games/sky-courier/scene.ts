import * as THREE from "three";
import { Earth, Stars } from "@/components/globe/earth";
import type { GlobeSceneHandle } from "@/components/globe/globe-host";
import { angleBetween, clamp, cross, damp, normalize, rotateAround, toLatLng, toVec3, type Vec3 } from "@/components/globe/math";
import { addLights, Arc, createBeam, Pin, placeOnGlobe } from "@/components/globe/objects";
import { Orbit } from "@/components/globe/orbit";
import { Stage } from "@/components/globe/stage";
import type { CourierCity } from "./cities";
import { buildCities, buildClouds, canGeometry, coinGeometry, parcelGeometry, planeGeometry, propellerGeometry, Sparks, StormModel, toyMaterial, Trails } from "./models";
import { DELIVER_ANGLE, type CourierSim, type SimEvent } from "./sim";

const DEG = Math.PI / 180;
/** Flight level in globe radii; mountains reach about 1.03. */
const LEVEL = 1.062;
const PLANE_SIZE = 0.0145;
const INTRO_SECONDS = 2.6;

export interface CourierHud {
  fuel: HTMLElement | null;
  express: HTMLElement | null;
  compass: HTMLElement | null;
  arrow: HTMLElement | null;
  distance: HTMLElement | null;
}

interface Options {
  container: HTMLElement;
  sim: CourierSim;
  locale: "en" | "de";
  reducedMotion: boolean;
  hud: CourierHud;
  onEvent: (event: SimEvent) => void;
  onLaunched: () => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

const v = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);
const scaled = (p: Vec3, s: number): Vec3 => [p[0] * s, p[1] * s, p[2] * s];

/** Draws the flight and feeds player input into the simulation. */
export class CourierScene implements GlobeSceneHandle {
  readonly ready: Promise<void>;
  /** Written by the controls. */
  readonly input = { steer: 0, boost: false };
  paused = false;
  /** Replaces player input, for tests. */
  autopilot: ((sim: CourierSim) => { steer: number; boost: boolean }) | null = null;
  private readonly stage: Stage;
  private readonly earth: Earth;
  private readonly stars = new Stars(1400);
  private readonly key: THREE.DirectionalLight;
  private readonly flight = new THREE.Group();
  private readonly plane = new THREE.Group();
  private readonly propeller: THREE.Mesh;
  private readonly shadow: THREE.Mesh;
  private readonly trails = new Trails();
  private readonly sparks: Sparks;
  private readonly beam = createBeam("#ffb938", 0.0075, 0.4);
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly coins: THREE.InstancedMesh;
  private readonly cans: THREE.InstancedMesh;
  private readonly storms: StormModel[] = [];
  private readonly parcels: { mesh: THREE.Mesh; from: Vec3; to: Vec3; t: number }[] = [];
  private readonly label: HTMLElement;
  private labelCity: CourierCity | null = null;
  private labelClock = 0;
  private orbit: Orbit | null = null;
  private arcs: Arc[] = [];
  private pins: Pin[] = [];
  private stopLabels: { element: HTMLElement; at: Vec3 }[] = [];
  private intro: number;
  private loaded = false;
  private look: Vec3;
  private bank = 0;
  private shake = 0;
  private hitStop = 0;
  private sunLng: number;
  private exhaust = 0;
  private ended = false;
  private disposed = false;
  private readonly matrix = new THREE.Matrix4();
  private readonly dummy = new THREE.Object3D();

  constructor(private readonly options: Options) {
    const { sim } = options;
    this.stage = new Stage({ container: options.container, fov: 58, near: 0.008, far: 60, onFrame: this.frame, onContextLost: options.onContextLost, onContextRestored: options.onContextRestored });
    const { scene, renderer } = this.stage;
    this.earth = new Earth(renderer, { segments: 208, lift: 0.034, night: 1, relief: 13 });
    this.key = addLights(scene).key;
    const sun = this.earth.sun;
    this.sunLng = toLatLng(sim.position).lng + 48;
    this.look = sim.heading;
    this.intro = options.reducedMotion ? 0 : INTRO_SECONDS;

    const paint = toyMaterial(sun, { vertexColors: true, glow: 0.2 });
    const body = new THREE.Mesh(planeGeometry(), paint);
    this.propeller = new THREE.Mesh(propellerGeometry(), paint);
    this.propeller.position.z = 0.99;
    this.plane.add(body, this.propeller);
    this.plane.scale.setScalar(PLANE_SIZE);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vUv; void main() { float body = smoothstep(0.09, 0.0, abs(vUv.x)) * smoothstep(0.42, 0.25, abs(vUv.y)); float wing = smoothstep(0.1, 0.02, abs(vUv.y + 0.09)) * smoothstep(0.48, 0.36, abs(vUv.x)); gl_FragColor = vec4(0.0, 0.01, 0.04, max(body, wing) * 0.42); }",
    }));
    this.shadow.scale.setScalar(PLANE_SIZE);
    this.shadow.renderOrder = 1;
    this.sparks = new Sparks(Math.min(2, window.devicePixelRatio || 1) * 1.6);

    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float uTime, uOpacity; varying vec2 vUv;
        void main() { float d = length(vUv) * 2.0; float turn = atan(vUv.y, vUv.x) / 6.28318 * 24.0 + uTime;
          float edge = smoothstep(0.06, 0.02, abs(d - 0.92)) * step(0.35, fract(turn)); float wave = smoothstep(0.09, 0.0, abs(d - fract(uTime * 0.5) * 0.9)) * 0.6;
          gl_FragColor = vec4(1.0, 0.82, 0.4, (edge + wave + 0.1 * step(d, 0.92)) * uOpacity);
          #include <colorspace_fragment>
        }`,
    }));
    this.ring.scale.setScalar(Math.sin(DELIVER_ANGLE));
    this.ring.renderOrder = 1;
    this.beam.visible = this.ring.visible = false;

    this.coins = new THREE.InstancedMesh(coinGeometry(), toyMaterial(sun, { vertexColors: true, glow: 0.42 }), 24);
    this.cans = new THREE.InstancedMesh(canGeometry(), toyMaterial(sun, { vertexColors: true, glow: 0.35 }), 6);
    this.coins.count = this.cans.count = 0;
    this.coins.frustumCulled = this.cans.frustumCulled = false;
    for (let i = 0; i < sim.tuning.maxStorms; i++) this.storms.push(new StormModel(sun, i * 0.37 + 0.1));
    this.flight.add(this.plane, this.shadow, this.trails.mesh, this.sparks.points, this.beam, this.ring, this.coins, this.cans, buildClouds(90, sun, sim.position), ...this.storms.map((s) => s.group));
    scene.add(this.earth.group, this.stars.points, this.flight);

    this.label = document.createElement("div");
    this.label.className = "pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-white opacity-0 shadow-lg transition-opacity duration-200";
    options.container.append(this.label);
    this.markTarget();
    this.ready = this.earth.ready.then(() => {
      if (this.disposed) return;
      this.flight.add(buildCities(sim.pool, (lat, lng) => this.earth.radiusAt(lat, lng), sun));
      this.markTarget();
      this.loaded = true;
      if (this.intro <= 0) options.onLaunched();
    });
    this.stage.start();
  }

  stats() { const { render, memory } = this.stage.renderer.info; return { calls: render.calls, triangles: render.triangles, textures: memory.textures }; }

  /** Turns the view into a map of the run: the globe with the flown route. */
  showRoute(insets: { top: number; bottom: number }) {
    if (this.orbit) { this.stage.setInsets(insets.top, insets.bottom); return; }
    const { sim } = this.options;
    this.ended = true;
    this.flight.visible = false;
    this.label.style.opacity = "0";
    this.stage.camera.fov = 40;
    this.stage.setInsets(insets.top, insets.bottom);
    this.stage.camera.up.set(0, 1, 0);
    const stops = [sim.start, ...sim.deliveries.map((d) => d.city)], here = toLatLng(sim.position);
    stops.forEach((city, i) => {
      if (i > 0) { const arc = new Arc(stops[i - 1], city, "#ffd166", 0.0034); this.arcs.push(arc); this.stage.scene.add(arc.mesh); }
      const pin = new Pin(i === 0 ? "#7cc4ff" : "#35e09a", 0.018, false);
      pin.place(city);
      this.pins.push(pin);
      this.stage.scene.add(pin.group);
      if (i > 0) this.addStop(String(i), toVec3(city.lat, city.lng));
    });
    this.orbit = new Orbit(this.stage, { lat: clamp(here.lat, -30, 40), lng: here.lng });
    this.orbit.distance = 1.5;
    this.orbit.fitGlobe = true;
    if (this.options.reducedMotion) { this.orbit.distance = this.orbit.homeDistance; this.arcs.forEach((a) => { a.progress = 1; }); }
    this.orbit.onInteract = () => { this.ended = false; };
  }

  dispose() {
    this.disposed = true;
    this.label.remove();
    this.stopLabels.forEach((l) => l.element.remove());
    this.orbit?.dispose();
    this.earth.dispose();
    this.stage.dispose();
  }

  private addStop(text: string, at: Vec3) {
    const element = document.createElement("div");
    element.className = "pointer-events-none absolute left-0 top-0 grid h-6 min-w-6 place-items-center rounded-full bg-emerald-400 px-1 text-[13px] font-bold text-slate-950 shadow-lg";
    element.textContent = text;
    this.options.container.append(element);
    this.stopLabels.push({ element, at });
  }

  private name(city: CourierCity) { return this.options.locale === "de" ? city.de : city.en; }

  private markTarget() {
    const { city } = this.options.sim.job, ground = this.earth.radiusAt(city.lat, city.lng);
    placeOnGlobe(this.beam, city.lat, city.lng, ground);
    placeOnGlobe(this.ring, city.lat, city.lng, ground + 0.004);
    this.beam.visible = this.ring.visible = false;
  }

  private frame = (dt: number, time: number) => {
    if (this.orbit) { this.routeFrame(dt, time); return; }
    const { sim, reducedMotion } = this.options;
    let step = this.loaded && !this.paused && !document.querySelector('[role="dialog"]') ? dt : 0;
    if (this.intro > 0) {
      this.intro -= step;
      if (this.intro <= 0) this.options.onLaunched();
    } else if (step) {
      if (this.hitStop > 0) { this.hitStop -= dt; step *= 0.35; }
      sim.update(step, this.autopilot ? this.autopilot(sim) : this.input);
      for (const event of sim.drain()) this.react(event);
      if (this.orbit) return;
    }
    // Everything below still animates a little while paused, except the flight itself.
    const up = v(sim.position), forward = v(sim.heading), at = scaled(sim.position, LEVEL);
    const glide = sim.phase === "fly" ? 0 : 1;
    this.bank = damp(this.bank, sim.steer * (sim.boosting ? 0.95 : 0.78), 9, dt);
    const side = new THREE.Vector3().crossVectors(up, forward);
    this.matrix.makeBasis(side, up, forward);
    this.plane.position.set(at[0], at[1], at[2]);
    if (!reducedMotion) this.plane.position.addScaledVector(up, Math.sin(time * 2.1) * 0.0006 - glide * 0.002);
    this.plane.quaternion.setFromRotationMatrix(this.matrix);
    this.dummy.rotation.set((sim.boosting ? 0.1 : 0) + glide * 0.22, this.bank * -0.18, this.bank);
    this.plane.quaternion.multiply(this.dummy.quaternion);
    this.propeller.rotation.z += dt * (glide ? 5 : 34);
    const place = toLatLng(sim.position), ground = this.earth.radiusAt(place.lat, place.lng);
    this.shadow.position.copy(up).multiplyScalar(ground + 0.0035);
    this.shadow.quaternion.setFromRotationMatrix(this.matrix);

    // Trails from the wing tips, exhaust while boosting.
    this.plane.updateMatrixWorld();
    const tip = (x: number) => new THREE.Vector3(x, 0.2, 0).applyMatrix4(this.plane.matrixWorld);
    if (step || !this.loaded) this.trails.update(dt, [tip(1.24), tip(-1.24)], side, (sim.boosting ? 0.75 : 0) + Math.abs(this.bank) * 0.35);
    if (sim.boosting && step) {
      this.exhaust += dt;
      if (this.exhaust > 0.03) { this.exhaust = 0; const p = new THREE.Vector3(0, 0, -1).applyMatrix4(this.plane.matrixWorld); this.sparks.emit([p.x, p.y, p.z], 2, "#ff9a3d", 0.008, 0.35, 1.5); }
    }
    this.sparks.update(dt);

    // Sun: one full day in four minutes.
    this.sunLng -= step * 1.5;
    this.earth.setSun(toVec3(12, this.sunLng));
    this.key.position.copy(this.earth.sun).multiplyScalar(5);

    this.drawTarget(time);
    this.drawPickups(time);
    this.drawStorms(dt, time);
    this.dropParcels(dt);
    this.chase(dt, at);
    this.earth.update(time);
    this.stars.update(time);
    this.drawLabel(dt);
    this.drawHud();
  };

  private react(event: SimEvent) {
    const { sim } = this.options;
    if (event.type === "delivered") {
      const { city } = event.delivery, ground = this.earth.radiusAt(city.lat, city.lng), to = toVec3(city.lat, city.lng, ground + 0.012);
      const mesh = new THREE.Mesh(parcelGeometry(), toyMaterial(this.earth.sun, { vertexColors: true, glow: 0.2 }));
      mesh.scale.setScalar(0.0075);
      this.flight.add(mesh);
      this.parcels.push({ mesh, from: scaled(sim.position, LEVEL - 0.006), to, t: 0 });
      this.sparks.emit(to, 46, "#ffd166", 0.05, 1.1, 3);
      this.sparks.emit(to, 20, "#6ff2b8", 0.035, 1.3, 3.4);
      if (!this.options.reducedMotion) this.hitStop = 0.12;
      this.showCity(city, 2.2, true);
    } else if (event.type === "job" || event.type === "skipped") {
      if (event.type === "job") this.markTarget();
    } else if (event.type === "coin" || event.type === "fuel") {
      this.sparks.emit(scaled(event.at, LEVEL), event.type === "coin" ? 8 : 18, event.type === "coin" ? "#ffd447" : "#43f0a8", 0.03, 0.55, 2);
    } else if (event.type === "storm") {
      if (!this.options.reducedMotion) this.shake = 1;
      this.sparks.emit(scaled(sim.position, LEVEL), 26, "#b9b4ff", 0.05, 0.6, 2.2);
    } else if (event.type === "empty") {
      this.sparks.emit(scaled(sim.position, LEVEL), 14, "#8a93a8", 0.012, 1.4, 4);
    }
    this.options.onEvent(event);
  }

  private chase(dt: number, at: Vec3) {
    const { sim, reducedMotion } = this.options, { camera } = this.stage;
    const portrait = this.stage.width < this.stage.height;
    // The camera swings after the nose instead of being bolted to it.
    const follow = 1 - Math.exp(-(reducedMotion ? 9 : 3.4) * dt), p = sim.position;
    let look: Vec3 = [0, 1, 2].map((i) => this.look[i] + (sim.heading[i] - this.look[i]) * follow) as Vec3;
    const along = look[0] * p[0] + look[1] * p[1] + look[2] * p[2];
    look = normalize([look[0] - p[0] * along, look[1] - p[1] * along, look[2] - p[2] * along]);
    this.look = look;
    const back = portrait ? 0.2 : 0.185, high = portrait ? 0.175 : 0.135, ahead = portrait ? 0.17 : 0.2;
    const eye = new THREE.Vector3(p[0] * (LEVEL + high) - look[0] * back, p[1] * (LEVEL + high) - look[1] * back, p[2] * (LEVEL + high) - look[2] * back);
    const focus = new THREE.Vector3(at[0] + look[0] * ahead - p[0] * 0.045, at[1] + look[1] * ahead - p[1] * 0.045, at[2] + look[2] * ahead - p[2] * 0.045);
    const roll = reducedMotion ? 0 : -this.bank * 0.16, side = cross(p, look);
    const up = new THREE.Vector3(p[0] + side[0] * roll, p[1] + side[1] * roll, p[2] + side[2] * roll);
    let fov = portrait ? 62 : 52;
    if (sim.boosting && !reducedMotion) fov += 9;
    if (this.intro > 0) {
      // Drop from orbit into the chase position.
      const t = 1 - this.intro / INTRO_SECONDS, e = 1 - (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
      const far = rotateAround(p, normalize(cross(p, look)), -0.5 * e);
      eye.lerp(v(scaled(far, 3.6)), e);
      focus.lerp(new THREE.Vector3(0, 0, 0), e);
      up.lerp(v(look), e);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.7);
      const s = this.shake * this.shake * 0.006;
      eye.x += (Math.random() - 0.5) * s; eye.y += (Math.random() - 0.5) * s; eye.z += (Math.random() - 0.5) * s;
    }
    camera.fov = damp(camera.fov, fov, 4, dt);
    camera.position.copy(eye);
    camera.up.copy(up);
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  private drawTarget(time: number) {
    const { sim } = this.options, near = clamp((sim.tuning.beamKm - sim.distanceKm) / 300, 0, 1), on = sim.beamOn && sim.phase === "fly";
    this.beam.visible = this.ring.visible = on;
    if (!on) return;
    this.beam.material.uniforms.uOpacity.value = near * 0.6;
    this.beam.material.uniforms.uTime.value = time;
    this.ring.material.uniforms.uOpacity.value = near;
    this.ring.material.uniforms.uTime.value = time;
  }

  private drawPickups(time: number) {
    const { sim } = this.options;
    let coins = 0, cans = 0;
    for (const item of sim.pickups) {
      const mesh = item.kind === "coin" ? this.coins : this.cans, index = item.kind === "coin" ? coins++ : cans++;
      if (index >= mesh.instanceMatrix.count) continue;
      this.dummy.position.set(item.at[0], item.at[1], item.at[2]).multiplyScalar(LEVEL + Math.sin(time * 2 + item.id) * 0.0015);
      this.dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v(item.at));
      this.dummy.rotateY(time * 2.4 + item.id * 0.6);
      this.dummy.scale.setScalar(item.kind === "coin" ? 0.0068 : 0.0085);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(index, this.dummy.matrix);
    }
    this.dummy.scale.setScalar(1);
    this.coins.count = Math.min(coins, this.coins.instanceMatrix.count);
    this.cans.count = Math.min(cans, this.cans.instanceMatrix.count);
    this.coins.instanceMatrix.needsUpdate = this.cans.instanceMatrix.needsUpdate = true;
  }

  private drawStorms(dt: number, time: number) {
    const { sim, reducedMotion } = this.options;
    for (const model of this.storms) if (model.group.visible && !sim.storms.some((s) => s.id === model.id)) model.group.visible = false;
    for (const storm of sim.storms) if (!this.storms.some((m) => m.group.visible && m.id === storm.id)) this.storms.find((m) => !m.group.visible)?.place(storm.id, storm.at);
    for (const model of this.storms) if (model.group.visible) model.update(dt, time, reducedMotion);
  }

  private dropParcels(dt: number) {
    for (let i = this.parcels.length - 1; i >= 0; i--) {
      const p = this.parcels[i];
      p.t += dt / 1.5;
      const t = Math.min(1, p.t), e = t * (2 - t);
      p.mesh.position.set(p.from[0] + (p.to[0] - p.from[0]) * e, p.from[1] + (p.to[1] - p.from[1]) * e, p.from[2] + (p.to[2] - p.from[2]) * e);
      p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.mesh.position.clone().normalize());
      p.mesh.rotateY(p.t * 3);
      if (p.t > 1.6) {
        p.mesh.removeFromParent();
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.parcels.splice(i, 1);
      }
    }
  }

  private showCity(city: CourierCity, seconds: number, target: boolean) {
    this.labelCity = city;
    this.labelClock = seconds;
    this.label.textContent = this.name(city);
    this.label.style.background = target ? "#34d399" : "";
    this.label.style.color = target ? "#03120c" : "";
  }

  /** Names the city below, so every flight teaches the map; the target is named once its beam is on. */
  private drawLabel(dt: number) {
    const { sim } = this.options;
    this.labelClock -= dt;
    if (this.labelClock <= 0 && this.intro <= 0) {
      this.labelClock = 0.2;
      let best: CourierCity | null = null, bestAngle = 5 * DEG;
      const ahead = normalize([0, 1, 2].map((i) => sim.position[i] + sim.heading[i] * 0.055) as Vec3);
      for (const city of sim.pool) {
        const angle = angleBetween(ahead, toVec3(city.lat, city.lng));
        if (angle < bestAngle) { best = city; bestAngle = angle; }
      }
      const target = sim.beamOn ? sim.job.city : null;
      if (target && angleBetween(sim.position, sim.job.at) < 14 * DEG) this.showCity(target, 0.2, true);
      else if (best) this.showCity(best, best === this.labelCity ? 0.2 : 0.9, false);
      else this.labelCity = null;
    }
    if (!this.labelCity) { this.label.style.opacity = "0"; return; }
    const { lat, lng } = this.labelCity, p = this.stage.project(toVec3(lat, lng, this.earth.radiusAt(lat, lng) + 0.03));
    const visible = !p.hidden && p.x > 10 && p.x < this.stage.width - 10 && p.y > 90 && p.y < this.stage.height - 90;
    this.label.style.opacity = visible ? "1" : "0";
    this.label.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }

  private drawHud() {
    const { sim, hud } = this.options;
    if (hud.fuel) { hud.fuel.style.transform = `scaleX(${sim.fuelShare.toFixed(3)})`; hud.fuel.dataset.low = sim.fuelShare < 0.25 ? "true" : "false"; }
    if (hud.express) hud.express.style.transform = `scaleX(${clamp(1 - sim.job.clock / sim.job.express, 0, 1).toFixed(3)})`;
    if (hud.compass) hud.compass.style.transform = `rotate(${(sim.bearingTo([0, 1, 0]) / DEG).toFixed(1)}deg)`;
    const helps = sim.difficulty === "easy" || sim.beamOn || Boolean(sim.practice);
    if (hud.arrow) { hud.arrow.style.transform = `rotate(${(sim.bearingTo(sim.job.at) / DEG).toFixed(1)}deg)`; hud.arrow.style.opacity = helps ? (sim.beamOn ? "1" : "0.55") : "0"; }
    if (hud.distance) {
      const text = helps ? `${(Math.round(sim.distanceKm / 50) * 50).toLocaleString(this.options.locale)} km` : "";
      if (hud.distance.textContent !== text) hud.distance.textContent = text;
    }
  }

  private routeFrame(dt: number, time: number) {
    const orbit = this.orbit!;
    if (this.ended && !this.options.reducedMotion && !orbit.flying) orbit.lng += dt * 6;
    orbit.update(dt);
    // Lit from the viewer's side: the route matters now, not the time of day.
    const c = this.stage.camera.position, dir = normalize([c.x, c.y, c.z]), sun = rotateAround(dir, [0, 1, 0], -0.5);
    this.earth.setSun([sun[0], sun[1] + 0.3, sun[2]]);
    this.key.position.copy(this.earth.sun).multiplyScalar(5);
    this.earth.update(time);
    this.stars.update(time);
    let budget = dt * 2.6;
    for (const arc of this.arcs) { if (budget <= 0) break; const add = Math.min(budget, 1 - arc.progress); arc.progress += add; budget -= add; }
    this.arcs.forEach((a) => a.update(time));
    this.pins.forEach((pin) => pin.update(dt, time, this.stage.camera));
    for (const { element, at } of this.stopLabels) {
      const p = this.stage.project(at);
      element.style.opacity = p.hidden ? "0" : "1";
      element.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, 8px)`;
    }
  }
}
