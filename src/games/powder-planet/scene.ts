import * as THREE from "three";
import type { GlobeSceneHandle } from "@/components/globe/globe-host";
import { clamp, damp, dot, EARTH_RADIUS_KM, toLatLng, toVec3, wrapLng, type LatLng, type Vec3 } from "@/components/globe/math";
import { Orbit } from "@/components/globe/orbit";
import { Stage } from "@/components/globe/stage";
import { feel, type Tap } from "./aim";
import { breadthOf, buildAtlas, middleOf, reach, wayTo, type Atlas, type Middle } from "./atlas";
import { Burst, FLIGHT_SECONDS } from "./burst";
import { sunFor, WhiteGlobe } from "./globe";
import { LEVEL, type Handful } from "./encore";
import { SKY } from "./glsl";
import { cloudSize, PowderMap, type Splash } from "./paint";
import { backdrop, globePicture } from "./portrait";
import { colourAt, placeOf } from "./powders";

const RAD = Math.PI / 180, FOV = 40;

/** Everything that was thrown so far. A scene that starts again paints it back. */
export interface Stroke { splash: Splash; dye?: { key: string; amount: number; /** The dye runs no further than this from where it landed, in radians. */ limit?: number } }

export interface Throw extends Stroke {
  /** Where the powder leaves the hand, in pixels of the page. */
  from?: { x: number; y: number };
  onLand?: () => void;
}

export interface SceneOptions {
  container: HTMLElement;
  reducedMotion: boolean;
  start: LatLng;
  /** Painted before the first frame. The scene adds to it. */
  strokes: Stroke[];
  onTap: (point: LatLng) => void;
  /** The player turned or zoomed the globe. */
  onInteract?: () => void;
  onFrame?: (dt: number) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

/** A country seen from the place where a throw came down. */
export interface Sight {
  /** Kilometres to its nearest border, 0 inside. */
  km: number;
  /** Which way its middle lies, 0 to 7 from north clockwise. */
  way: number;
  /** Where powder that is meant for it lands: under the finger, or on the country if that is just beside it. */
  at: Vec3;
}

interface Pin { element: HTMLElement; at: Vec3 }

/** An orbit that also keeps clear of a panel on the right. */
class PanelOrbit extends Orbit {
  right = 0;
  constructor(private readonly view: Stage, start: LatLng) { super(view, start); }
  override get homeDistance(): number {
    // The base class already asks while it is being built.
    if (!this.view) return super.homeDistance;
    const { camera, freeHeight, width, height } = this.view;
    return 1.04 / Math.sin(Math.atan(Math.tan((camera.fov / 2) * RAD) * (Math.min(freeHeight, width - this.right) / height)));
  }
}

export class PowderScene implements GlobeSceneHandle {
  readonly ready: Promise<void>;
  readonly orbit: PanelOrbit;
  atlas: Atlas | null = null;
  private readonly stage: Stage;
  private readonly powder: PowderMap;
  private readonly burst = new Burst();
  private globe: WhiteGlobe | null = null;
  private readonly pins = new Map<string, Pin>();
  private readonly middles = new Map<string, Middle>();
  private later: { at: number; run: () => void }[] = [];
  private crosshair: HTMLElement | null = null;
  private readonly veil = veil();
  private insets = { top: 0, bottom: 0, right: 0 };
  private goal = this.insets;
  private ground: HTMLCanvasElement | null = null;
  private time = 0;
  private spin = 0;
  private disposed = false;
  private readonly abort = new AbortController();

  constructor(private readonly options: SceneOptions) {
    this.stage = new Stage({ container: options.container, fov: FOV, onFrame: this.frame, onContextLost: options.onContextLost, onContextRestored: () => { this.repaint(); options.onContextRestored(); } });
    this.stage.scene.add(sky(), this.veil, this.burst.points);
    this.powder = new PowderMap(this.stage.renderer);
    this.orbit = new PanelOrbit(this.stage, options.start);
    this.orbit.fitGlobe = true;
    this.orbit.onTap = options.onTap;
    this.orbit.onInteract = () => { this.spin = 0; options.onInteract?.(); };
    this.ready = this.load();
  }

  private async load() {
    const response = await fetch("/geo/countries-50m.json", { signal: this.abort.signal });
    if (!response.ok) throw new Error(`Map: ${response.status}`);
    const source: unknown = await response.json();
    if (this.disposed) return;
    this.atlas = buildAtlas(source);
    this.globe = new WhiteGlobe(this.atlas, this.powder);
    this.stage.scene.add(this.globe.group);
    this.repaint();
    this.stage.start();
    // Two frames: shaders are compiled and the globe stands in its place.
    await new Promise<void>((done) => { this.later.push({ at: this.time + 0.05, run: done }); });
  }

  /** Paints all earlier throws again: after a retry or when the graphics card lost its memory. */
  private repaint() {
    this.powder.wipe();
    for (const { splash, dye } of this.options.strokes) {
      this.powder.add(splash);
      if (dye) this.globe?.dye(dye.key, splash.place, dye.amount, splash.at, 0, dye.limit);
    }
  }

  // ── Looking ──

  /** Pixels covered by the bar at the top and by a panel at the bottom or on the right. The globe glides to its new place. */
  setInsets(top: number, bottom: number, right: number) {
    this.goal = { top, bottom, right };
    if (this.time < 0.5 || this.options.reducedMotion) this.settleInsets(1);
  }

  private settleInsets(share: number) {
    const { insets, goal } = this;
    if (insets.top === goal.top && insets.bottom === goal.bottom && insets.right === goal.right) return;
    const near = (from: number, to: number) => (Math.abs(to - from) < 0.5 ? to : from + (to - from) * share);
    this.insets = { top: near(insets.top, goal.top), bottom: near(insets.bottom, goal.bottom), right: near(insets.right, goal.right) };
    this.orbit.right = this.insets.right;
    this.stage.setInsets(this.insets.top, this.insets.bottom);
    this.shift();
  }

  /** The stage only knows insets at the top and the bottom. */
  private shift() {
    const { camera, width, height } = this.stage, { top, bottom, right } = this.insets;
    if (right) camera.setViewOffset(width, height, right / 2, (bottom - top) / 2, width, height);
  }

  setCrosshair(element: HTMLElement | null) { this.crosshair = element; }
  get facing(): LatLng { return { lat: this.orbit.lat, lng: this.orbit.lng }; }

  /** The roomiest place of a country. */
  middle(key: string): Middle | null {
    const owner = this.atlas?.owners.get(key);
    if (owner === undefined || !this.atlas) return null;
    let known = this.middles.get(key);
    if (!known) { known = middleOf(this.atlas, owner); this.middles.set(key, known); }
    return known;
  }

  /** Radius in degrees of a circle as large as the main part of a country. */
  breadth(key: string): number {
    const owner = this.atlas?.owners.get(key);
    return owner === undefined || !this.atlas ? 1 : breadthOf(this.atlas, owner);
  }

  /** What lies around a point, as distances on the screen. */
  tap(point: LatLng): Tap {
    const { x, y, z } = this.stage.camera.position;
    return this.atlas ? feel(this.atlas, point, { at: [x, y, z], project: (at) => this.stage.project(at), scale: (at) => this.pixelsPerDegree(at) }, (key) => this.middle(key)) : { near: [], inside: null, middle: 0 };
  }

  /** Where a country lies from a point. */
  sight(key: string, point: LatLng): Sight {
    const atlas = this.atlas, owner = atlas?.owners.get(key), middle = this.middle(key), here = toVec3(point.lat, point.lng);
    if (!atlas || owner === undefined || !middle) return { km: 0, way: 0, at: here };
    const near = reach(atlas, owner, point);
    return { km: near.angle * EARTH_RADIUS_KM, way: wayTo(point, middle), at: near.angle === 0 ? here : breadthOf(atlas, owner) < 0.35 ? toVec3(middle.lat, middle.lng) : near.at };
  }

  /** Pixels one degree of ground takes at a place, seen from here. */
  pixelsPerDegree(at: Vec3): number {
    const c = this.stage.camera.position, deep = Math.hypot(at[0] - c.x, at[1] - c.y, at[2] - c.z);
    return (this.stage.height * RAD) / (2 * Math.tan((FOV / 2) * RAD) * deep);
  }

  /** Turns to a country unless it is well in view already. Tells whether the globe moves. */
  show(key: string): boolean {
    const middle = this.middle(key);
    if (!middle) return false;
    const { x, y, hidden } = this.stage.project(toVec3(middle.lat, middle.lng)), edge = 40, { top, bottom, right } = this.insets;
    if (!hidden && x > edge && x < this.stage.width - right - edge && y > top + edge && y < this.stage.height - bottom - edge && this.angleTo(middle) < 1.05) return false;
    this.orbit.flyTo(middle, clamp(this.orbit.distance, 1.6, this.orbit.homeDistance), this.options.reducedMotion ? 0 : 0.9);
    return true;
  }

  private angleTo(point: LatLng) { return Math.acos(clamp(dot(toVec3(point.lat, point.lng), toVec3(this.orbit.lat, this.orbit.lng)), -1, 1)); }

  // ── Throwing ──

  /** Powder flies, bursts and dyes. `onLand` runs when it hits, at once with reduced motion. */
  throwPowder({ from, splash, dye, onLand }: Throw) {
    const { options } = this, tint = colourAt(splash.place), still = options.reducedMotion, stroke = { splash, dye };
    const land = () => {
      options.strokes.push(stroke);
      if (still) this.powder.add(splash); else this.powder.throw(splash);
      if (dye) {
        const reach = this.atlas ? breadthOf(this.atlas, this.atlas.owners.get(dye.key) ?? 0) : 1;
        this.globe?.dye(dye.key, splash.place, dye.amount, splash.at, still ? 0 : 0.55 + Math.min(0.5, reach * 0.03), dye.limit);
        if (!still) this.globe?.flash(dye.key, dye.amount >= 1 ? 1 : 0.55);
      }
      if (!still) {
        const pixel = 1 / (this.pixelsPerDegree(splash.at) / RAD), size = clamp((splash.size * 1.55) / pixel, 58, 150);
        this.burst.burst(splash.at, tint, size * pixel, size, this.time);
      }
      onLand?.();
    };
    if (still || !from) { land(); return; }
    const box = options.container.getBoundingClientRect(), start = this.hand(from.x - box.left, from.y - box.top);
    this.burst.fly(start, splash.at, tint, this.time);
    this.later.push({ at: this.time + FLIGHT_SECONDS, run: land });
  }

  /** A place in front of the globe that is seen at these pixels. */
  private hand(x: number, y: number): Vec3 {
    const { camera, width, height } = this.stage, p = new THREE.Vector3((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const deep = Math.max(0.12, this.orbit.distance - 1.25);
    p.multiplyScalar(deep).add(camera.position);
    return [p.x, p.y, p.z];
  }

  after(seconds: number, run: () => void) { this.later.push({ at: this.time + seconds, run }); }

  // ── Labels ──

  /** Keeps an element over a place on the ground; hides it behind the globe. */
  pin(id: string, element: HTMLElement | null, at: Vec3) {
    if (element) this.pins.set(id, { element, at }); else this.pins.delete(id);
  }

  private placeLabels() {
    for (const { element, at } of this.pins.values()) {
      const { x, y, hidden } = this.stage.project(at), half = element.offsetWidth / 2 + 6, left = clamp(x, half, Math.max(half, this.stage.width - this.insets.right - half));
      // Below the place where there is no room above it. The tip keeps pointing at it.
      const below = y - element.offsetHeight - 16 < this.insets.top;
      element.toggleAttribute("data-below", below);
      element.style.setProperty("--tip", `${(x - left).toFixed(1)}px`);
      element.style.transform = `translate(-50%, ${below ? "0" : "-100%"}) translate(${left.toFixed(1)}px, ${(below ? y + 14 : y - 12).toFixed(1)}px)`;
      element.style.opacity = hidden ? "0" : "1";
    }
    if (this.crosshair) this.crosshair.style.transform = `translate(-50%, -50%) translate(${((this.stage.width - this.insets.right) / 2).toFixed(1)}px, ${this.stage.centerY.toFixed(1)}px)`;
  }

  // ── The end ──

  /** Shows the whole globe and lets it turn once, while the last handfuls hit whatever comes into view. */
  finale({ facing, handfuls }: { facing: number; handfuls: readonly Handful[] }, seconds: number, onLand: () => void, onEnd: () => void) {
    const still = this.options.reducedMotion, size = cloudSize(16);
    const fling = ({ at, powder, seed }: Handful) => {
      const { left, width, bottom } = this.options.container.getBoundingClientRect();
      this.throwPowder({ from: still ? undefined : { x: left + (width - this.insets.right) * (0.3 + seed * 0.4), y: bottom - this.insets.bottom + 10 }, splash: { at, size, place: placeOf(powder), seed, strength: 0.92 }, onLand });
    };
    this.orbit.flyTo({ lat: LEVEL, lng: facing }, this.orbit.homeDistance, still ? 0 : 1.1);
    if (still) { this.orbit.fitGlobe = true; handfuls.forEach(fling); onEnd(); return; }
    this.after(1.15, () => {
      this.orbit.fitGlobe = true;
      this.spin = 360 / seconds;
      for (const handful of handfuls) this.after(Math.max(0, handful.when * seconds - FLIGHT_SECONDS), () => fling(handful));
      this.after(seconds, () => { this.spin = 0; onEnd(); });
    });
  }

  /** The globe as it stands, and clouds of powder to put behind it. */
  pictures(seed: number): { globe: HTMLCanvasElement; ground: HTMLCanvasElement } | null {
    const { stage } = this;
    if (!this.globe || this.disposed) return null;
    this.ground ??= backdrop(stage, this.globe.tones, seed);
    const globe = globePicture(stage, this.globe, this.facing, [this.burst.points, this.veil, this.globe.rings]);
    // The screen shows the last thing that was drawn.
    this.globe.update(0, this.light());
    stage.renderer.render(stage.scene, stage.camera);
    return globe && this.ground && { globe, ground: this.ground };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    this.orbit.dispose();
    this.powder.dispose();
    this.stage.dispose();
  }

  private light() {
    const { renderer, camera, height } = this.stage;
    if (this.globe) sunFor(camera, this.globe.sun.value);
    return { pixel: (2 * Math.tan((FOV / 2) * RAD)) / height, ratio: renderer.getPixelRatio(), distance: this.orbit.distance };
  }

  private frame = (dt: number, time: number) => {
    this.time = time;
    this.settleInsets(1 - damp(1, 0, 9, dt));
    this.shift();
    this.veil.material.uniforms.uEdge.value.set(this.insets.bottom, this.insets.right, this.stage.width, this.stage.height);
    if (this.spin && !this.orbit.flying) this.orbit.lng = wrapLng(this.orbit.lng + this.spin * dt);
    this.orbit.update(dt);
    if (this.later.length) {
      const due = this.later.filter((entry) => entry.at <= time);
      this.later = this.later.filter((entry) => entry.at > time);
      for (const { run } of due) run();
    }
    this.powder.update(dt);
    const view = this.light();
    this.globe?.update(dt, view);
    this.burst.update(time, view.ratio);
    this.placeLabels();
    this.options.onFrame?.(dt);
  };

  /** Numbers for tests in the browser. */
  get stats() { return { triangles: this.globe?.triangles, calls: this.stage.renderer.info.render.calls, drawn: this.stage.renderer.info.render.triangles, distance: this.orbit.distance, facing: toLatLng([this.stage.camera.position.x, this.stage.camera.position.y, this.stage.camera.position.z]) }; }
}

const SCREEN = "varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }";

function sky(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: SCREEN, fragmentShader: `${SKY} varying vec2 vAt; void main() { gl_FragColor = vec4(sky(vAt), 1.0); }` }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** The same ground once more behind the panel, over the globe but under flying powder: a large globe sinks into it. */
function veil(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true,
    uniforms: { uEdge: { value: new THREE.Vector4(0, 0, 1, 1) } }, vertexShader: SCREEN,
    fragmentShader: `${SKY} varying vec2 vAt; uniform vec4 uEdge;
      void main() {
        float shown = max(uEdge.x > 0.0 ? smoothstep(uEdge.x + 16.0, uEdge.x - 14.0, vAt.y * uEdge.w) : 0.0, uEdge.y > 0.0 ? smoothstep(uEdge.y + 16.0, uEdge.y - 14.0, (1.0 - vAt.x) * uEdge.z) : 0.0);
        if (shown <= 0.0) discard;
        gl_FragColor = vec4(sky(vAt), shown);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}
