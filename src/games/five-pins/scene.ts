import * as THREE from "three";
import { Earth, Stars } from "@/components/globe/earth";
import type { GlobeSceneHandle } from "@/components/globe/globe-host";
import { angleBetween, clamp, damp, rotateAround, slerp, toLatLng, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { addLights, Arc, Pin } from "@/components/globe/objects";
import { Orbit } from "@/components/globe/orbit";
import { Stage } from "@/components/globe/stage";

export const GUESS_COLOR = "#ff5a7a";
export const TRUTH_COLOR = "#35e09a";

interface Options {
  container: HTMLElement;
  reducedMotion: boolean;
  onPick: (point: LatLng) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

export interface RoundMark { guess: LatLng; truth: LatLng; label: string }
interface Label { element: HTMLElement; at: Vec3 }

/** Everything drawn in Five Pins. React only calls these methods and never touches three.js. */
export class FivePinsScene implements GlobeSceneHandle {
  readonly ready: Promise<void>;
  private readonly stage: Stage;
  private readonly earth: Earth;
  private readonly stars = new Stars();
  readonly orbit: Orbit;
  private readonly guess = new Pin(GUESS_COLOR);
  private readonly truth = new Pin(TRUTH_COLOR);
  private readonly key: THREE.DirectionalLight;
  private arcs: Arc[] = [];
  private pins: Pin[] = [];
  private labels: Label[] = [];
  private readonly reducedMotion: boolean;
  private reveal: { a: Vec3; b: Vec3; arc: Arc; t: number; duration: number; from: number; to: number; end: Vec3; done: () => void } | null = null;
  private spin = false;
  private insetTarget = { top: 0, bottom: 0 };
  private inset = { top: 0, bottom: 0 };
  private crosshair: HTMLElement | null = null;

  constructor(options: Options) {
    this.reducedMotion = options.reducedMotion;
    this.stage = new Stage({ container: options.container, onFrame: this.frame, onContextLost: options.onContextLost, onContextRestored: options.onContextRestored });
    this.earth = new Earth(this.stage.renderer, { segments: 128 });
    this.key = addLights(this.stage.scene).key;
    this.stage.scene.add(this.earth.group, this.stars.points, this.guess.group, this.truth.group);
    this.orbit = new Orbit(this.stage, { lat: 18, lng: 12 });
    this.orbit.fitGlobe = true;
    this.orbit.onTap = options.onPick;
    this.orbit.onInteract = () => { this.spin = false; };
    this.ready = this.earth.ready;
    this.stage.start();
  }

  setCrosshair(element: HTMLElement | null) { this.crosshair = element; }

  setInsets(top: number, bottom: number) {
    this.insetTarget = { top, bottom };
    if (this.reducedMotion || this.inset.top === 0) { this.inset = { top, bottom }; this.stage.setInsets(top, bottom); }
  }

  /** Coordinate in the middle of the free area. */
  center(): LatLng { return { lat: this.orbit.lat, lng: this.orbit.lng }; }

  setGuess(point: LatLng | null) {
    if (point) this.guess.place(point, !this.reducedMotion); else this.guess.hide();
  }

  /** Flies an arc from the guess to the right place with the camera behind it. */
  showTruth(guess: LatLng, truth: LatLng, name: string, done: () => void) {
    const a = toVec3(guess.lat, guess.lng), b = toVec3(truth.lat, truth.lng), angle = angleBetween(a, b);
    const arc = new Arc(guess, truth, "#ffd166");
    this.arcs.push(arc);
    this.stage.scene.add(arc.mesh);
    // Both ends stay in view when that is possible, otherwise the right place wins.
    const end = angle < 1.75 ? slerp(a, b, 0.5) : slerp(a, b, 0.72);
    const home = this.orbit.homeDistance, half = Math.min(angle / 2, 1.1);
    const fit = Math.tan((this.stage.camera.fov / 2) * (Math.PI / 180)) * Math.min(this.stage.freeHeight, this.stage.width) / this.stage.height * 0.68;
    const distance = clamp(Math.cos(half) + Math.sin(half) / fit, 1.32, home);
    this.orbit.enabled = false;
    const finish = () => {
      arc.progress = 1;
      this.truth.place(truth, !this.reducedMotion);
      this.addLabel(name, b, "truth");
      this.orbit.enabled = true;
      done();
    };
    if (this.reducedMotion) {
      this.orbit.flyTo(toLatLng(end), distance, 0);
      finish();
      return;
    }
    this.reveal = { a, b, arc, t: 0, duration: clamp(0.9 + angle * 0.75, 1, 2.6), from: this.orbit.distance, to: distance, end, done: finish };
  }

  nextRound() {
    this.clearMarks();
    this.guess.hide();
    this.truth.hide();
    this.orbit.flyTo({ lat: clamp(this.orbit.lat, -35, 45), lng: this.orbit.lng }, this.orbit.homeDistance, this.reducedMotion ? 0 : 0.9);
    this.orbit.fitGlobe = true;
  }

  /** Final view: all arcs of the run on a slowly turning globe. */
  showOverview(rounds: RoundMark[]) {
    this.clearMarks();
    this.guess.hide();
    this.truth.hide();
    for (const round of rounds) {
      const arc = new Arc(round.guess, round.truth, "#ffd166", 0.0034);
      const truth = new Pin(TRUTH_COLOR, 0.034, false), guess = new Pin(GUESS_COLOR, 0.022, false);
      truth.place(round.truth);
      guess.place(round.guess);
      this.arcs.push(arc);
      this.pins.push(truth, guess);
      this.stage.scene.add(arc.mesh, truth.group, guess.group);
      this.addLabel(round.label, toVec3(round.truth.lat, round.truth.lng), "small");
    }
    this.orbit.flyTo({ lat: 14, lng: rounds[rounds.length - 1]?.truth.lng ?? 0 }, this.orbit.homeDistance, this.reducedMotion ? 0 : 1.4);
    this.orbit.fitGlobe = true;
    this.spin = !this.reducedMotion;
    if (this.reducedMotion) this.arcs.forEach((arc) => { arc.progress = 1; });
  }

  /** Numbers for the performance budget. */
  stats() { const { render, memory } = this.stage.renderer.info; return { calls: render.calls, triangles: render.triangles, textures: memory.textures }; }

  dispose() {
    this.labels.forEach((l) => l.element.remove());
    this.orbit.dispose();
    this.earth.dispose();
    this.stage.dispose();
  }

  private clearMarks() {
    this.arcs.forEach((arc) => arc.dispose());
    this.pins.forEach((pin) => {
      pin.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      pin.group.removeFromParent();
    });
    this.labels.forEach((l) => l.element.remove());
    this.arcs = [];
    this.pins = [];
    this.labels = [];
  }

  private addLabel(text: string, at: Vec3, kind: "truth" | "small") {
    const element = document.createElement("div");
    element.className = kind === "truth"
      ? "pointer-events-none absolute left-0 top-0 max-w-[70vw] truncate rounded-full bg-emerald-400 px-3 py-1 text-sm font-bold text-slate-950 shadow-lg"
      : "pointer-events-none absolute left-0 top-0 grid h-6 min-w-6 place-items-center rounded-full bg-emerald-400 px-1 text-xs font-extrabold text-slate-950 shadow-lg";
    element.textContent = text;
    this.stage.container.append(element);
    this.labels.push({ element, at });
  }

  private frame = (dt: number, time: number) => {
    const { orbit, stage } = this;
    if (Math.abs(this.inset.top - this.insetTarget.top) + Math.abs(this.inset.bottom - this.insetTarget.bottom) > 0.5) {
      this.inset.top = damp(this.inset.top, this.insetTarget.top, 9, dt);
      this.inset.bottom = damp(this.inset.bottom, this.insetTarget.bottom, 9, dt);
      stage.setInsets(this.inset.top, this.inset.bottom);
    }
    if (this.reveal) {
      const r = this.reveal;
      r.t = Math.min(1, r.t + dt / r.duration);
      const e = r.t * r.t * (3 - 2 * r.t), settle = Math.pow(r.t, 3);
      r.arc.progress = e;
      const view = toLatLng(slerp(slerp(r.a, r.b, e), r.end, settle));
      // Also glide from wherever the player was looking.
      orbit.lat = damp(orbit.lat, view.lat, 9, dt);
      orbit.lng = r.t < 1 ? orbit.lng + (((view.lng - orbit.lng + 540) % 360) - 180) * (1 - Math.exp(-9 * dt)) : orbit.lng;
      orbit.distance = r.from + (r.to - r.from) * e + Math.sin(Math.PI * e) * 0.35;
      if (r.t >= 1) {
        const target = toLatLng(r.end);
        this.reveal = null;
        r.done();
        orbit.flyTo(target, r.to, 0.45);
      }
    } else {
      for (const arc of this.arcs) arc.progress = Math.min(1, arc.progress + dt / 1.2);
      if (this.spin && !orbit.flying) orbit.lng += dt * 7;
    }
    orbit.update(this.reveal ? 0 : dt);
    this.earth.update(time);
    this.stars.update(time);
    // The sun stays over the viewer's left shoulder: the side you look at is always lit.
    const c = stage.camera.position, front: Vec3 = [c.x, c.y, c.z];
    const len = Math.hypot(...front), dir: Vec3 = [front[0] / len, front[1] / len, front[2] / len];
    const side = rotateAround(dir, [0, 1, 0], -0.75);
    this.earth.setSun([side[0], side[1] + 0.45, side[2]]);
    this.key.position.copy(this.earth.sun).multiplyScalar(5);
    this.guess.update(dt, time, stage.camera);
    this.truth.update(dt, time, stage.camera);
    this.pins.forEach((pin) => pin.update(dt, time, stage.camera));
    this.arcs.forEach((arc) => arc.update(time));
    for (const { element, at } of this.labels) {
      const p = stage.project(at);
      element.style.opacity = p.hidden ? "0" : "1";
      const half = element.offsetWidth / 2 + 6;
      element.style.transform = `translate(${clamp(p.x, half, stage.width - half)}px, ${p.y}px) translate(-50%, 14px)`;
    }
    if (this.crosshair) this.crosshair.style.transform = `translate(-50%, -50%) translateY(${stage.centerY}px)`;
  };
}
