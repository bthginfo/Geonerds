import * as THREE from "three";
import type { GlobeSceneHandle } from "@/components/globe/globe-host";
import { angleBetween, clamp, damp, EARTH_RADIUS_KM, rotateAround, slerp, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { Orbit } from "@/components/globe/orbit";
import { Stage } from "@/components/globe/stage";
import { Evening } from "./evening";
import { FoldedHeart } from "./folded-heart";
import css from "./halfway.module.css";
import type { Round } from "./logic";
import { Mark } from "./marks";
import { Meeting } from "./meeting";
import { PAPER } from "./paper";
import { PaperEarth, type PaperShared } from "./paper-earth";
import { Rider } from "./riders";
import type { Verdict } from "./scoring";
import { heartSound } from "./sounds";
import { Tag } from "./tags";

const FOV = 40, HALF = Math.tan((FOV / 2) * (Math.PI / 180));
/** Closest look at a meeting, so that neighbouring cities still show some land around them. */
const CLOSEST = 1.22;
/** Room above and below the globe for the two who stand at the poles. */
const CROWD = 44;
/** Things on the globe grow a little with the room there is; 380 pixels are a usual phone. */
const growth = (width: number, height: number) => clamp(Math.min(width, height) / 380, 0.78, 1.4);

interface Options {
  container: HTMLElement;
  reducedMotion: boolean;
  borders: boolean;
  onPick: (point: LatLng) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

/** Pixels covered by panels at the edges of the window. */
export interface Layout { top: number; bottom: number; right: number }

export interface MeetingView { round: Round; heart: LatLng; /** The nearest right point. */ goal: LatLng; verdict: Verdict; /** "240 km" */ away: string }

interface Stop { at: Vec3; mark: Mark; tag: Tag | null }

/** Everything drawn in this game. React only calls these methods and never touches three.js. */
export class HeartScene implements GlobeSceneHandle {
  readonly ready: Promise<void>;
  readonly orbit: Orbit;
  private readonly stage: Stage;
  private readonly shared: PaperShared = { uSun: { value: new THREE.Vector3(0, 0, 1) }, uPixel: { value: 0.005 } };
  private readonly earth: PaperEarth;
  private readonly evening = new Evening();
  private readonly heart: FoldedHeart;
  private readonly calm: boolean;
  private layout: Layout = { top: 0, bottom: 0, right: 0 };
  private target: Layout = { top: 0, bottom: 0, right: 0 };
  private crosshair: HTMLElement | null = null;
  private round: Round | null = null;
  private names: readonly [string, string] = ["", ""];
  private stops: (Stop | null)[] = [null, null];
  private riders: readonly [Rider, Rider] | null = null;
  private meeting: Meeting | null = null;
  private away: { tag: Tag; from: Vec3; to: Vec3 } | null = null;
  /** Where the player's heart stood before it jumped to the birds. */
  private trace: Mark | null = null;
  private done: (() => void) | null = null;
  private since = 0;
  /** Looks at the question or the answer again when the room for the globe changes, until the player turns it. */
  private look: ((seconds: number) => void) | null = null;
  /** Seconds the camera still rests on both poles before it turns to the last question. */
  private rest = 0;
  /** Where the camera goes for a meeting. It leaves with the next frame, when the room for the answer is known. */
  private leave: (() => void) | null = null;

  constructor(options: Options) {
    this.calm = options.reducedMotion;
    this.stage = new Stage({ container: options.container, fov: FOV, onFrame: this.frame, onContextLost: options.onContextLost, onContextRestored: options.onContextRestored });
    this.stage.renderer.setClearColor(PAPER.dusk, 1);
    this.earth = new PaperEarth(this.stage.renderer, this.shared, { borders: options.borders });
    this.heart = new FoldedHeart(this.shared);
    this.stage.scene.add(this.evening.mesh, this.earth.group, this.heart.group);
    this.orbit = new Orbit(this.stage, { lat: 20, lng: 10 });
    this.orbit.onTap = options.onPick;
    this.orbit.onInteract = () => { this.look = null; };
    this.stage.container.addEventListener("pointerdown", this.tapped);
    this.ready = this.earth.ready;
    this.stage.start();
  }

  setCrosshair(element: HTMLElement | null) { this.crosshair = element; }

  setLayout(layout: Layout) {
    const { top, bottom, right } = this.target;
    if (layout.top === top && layout.bottom === bottom && layout.right === right) return;
    this.target = layout;
    // At the start and when the window is turned everything stands at its new place at once.
    if (top === 0 || layout.right !== right || this.calm) { this.layout = layout; this.applyLayout(); }
    if (!this.busy) this.look?.(this.meeting ? 0.45 : 0);
  }

  /** Coordinate in the middle of the free area. */
  center(): LatLng { return { lat: this.orbit.lat, lng: this.orbit.lng }; }

  /** The next couple: its marks and names, and a first look at the globe. */
  ask(round: Round, names: readonly [string, string], glide: boolean) {
    this.clear();
    this.round = round;
    this.names = names;
    round.marked.forEach((marked, i) => { if (marked && round.couple) this.pin(i as 0 | 1); });
    if (!round.couple) {
      const greet = glide && !this.calm ? 0.95 : 99;
      this.riders = [new Rider("bear", [0, 1, 0], this.shared, greet), new Rider("penguin", [0, -1, 0], this.shared, greet + 0.3)];
      this.stage.scene.add(...this.riders.map((rider) => rider.group));
    }
    const show = (seconds: number) => {
      const { at, span } = round.view;
      this.orbit.flyTo(at, span ? this.distanceFor(span, 0.94) : this.home, this.calm ? 0 : seconds);
    };
    this.look = show;
    this.rest = 0;
    if (!glide || this.calm) { show(0); return; }
    this.orbit.enabled = false;
    if (round.couple) { show(0.95); return; }
    // First a look at both of them, then a turn that hides the answer again.
    this.orbit.flyTo({ lat: 0, lng: round.view.at.lng }, this.home, 0.95);
    this.rest = 0.75;
  }

  /** The camera is on its way and nobody can steer. */
  get busy() { return !this.orbit.enabled; }

  setHeart(point: LatLng, animate = true) {
    this.heart.place(point, animate && !this.calm);
    this.heart.beating = !this.calm;
  }

  /** Birds, ribbons, heart: the answer. `done` follows when everything can be seen. */
  meet({ round, heart, goal, verdict, away }: MeetingView, done: () => void) {
    this.rest = 0;
    this.heart.beating = false;
    const a = toVec3(round.a.lat, round.a.lng), b = toVec3(round.b.lat, round.b.lng), middle = toVec3(round.middle.lat, round.middle.lng), from = toVec3(heart.lat, heart.lng), to = toVec3(goal.lat, goal.lng);
    this.meeting = new Meeting(
      { a, b, middle, heart: from, goal: to, reach: round.reach / EARTH_RADIUS_KM, good: verdict.good, spot: verdict.spot, riders: this.riders ?? undefined },
      this.shared,
      {
        takeOff: (seconds) => heartSound.fly(seconds),
        meet: () => { heartSound.meet(); if (!verdict.good) this.heart.drooping = true; },
        hold: () => {
          this.heart.rejoice();
          heartSound.beat();
          if (verdict.spot) return;
          this.trace = new Mark(heart, PAPER.heart, this.shared, !this.calm, 11);
          this.stage.scene.add(this.trace.mesh);
        },
      },
    );
    this.stage.scene.add(this.meeting.group);
    if (!verdict.spot) this.away = { tag: new Tag(this.stage.container, away, css.away), from, to };
    const half = clamp(Math.max(angleBetween(a, b) / 2, angleBetween(from, middle)), 0, 1.2);
    this.orbit.enabled = false;
    this.look = (seconds) => this.orbit.flyTo(round.middle, this.distanceFor(half, 0.76), this.calm ? 0 : seconds);
    this.leave = () => this.look?.(1.15);
    this.done = done;
    this.since = 0;
    if (this.calm) this.meeting.finish();
  }

  /** Straight to the end of what is under way: the first look at the globe, or the meeting. */
  skip() {
    if (this.busy && !this.meeting) { this.rest = 0; this.look?.(0.3); return; }
    if (!this.done || !this.meeting || this.since < 0.6) return;
    this.meeting.finish();
    if (this.orbit.flying) this.look?.(0.25);
  }

  /** Numbers for the performance budget. */
  stats() { const { render, memory } = this.stage.renderer.info; return { calls: render.calls, triangles: render.triangles, textures: memory.textures, geometries: memory.geometries }; }

  /** Where a point is on the screen, for tests. */
  spot(point: LatLng) { return this.stage.project(toVec3(point.lat, point.lng)); }

  dispose() {
    this.clear();
    this.stage.container.removeEventListener("pointerdown", this.tapped);
    this.orbit.dispose();
    this.earth.dispose();
    this.stage.dispose();
  }

  private tapped = () => this.skip();

  private clear() {
    this.stops.forEach((stop) => { stop?.mark.dispose(); stop?.tag?.remove(); });
    this.stops = [null, null];
    this.away?.tag.remove();
    this.away = null;
    this.trace?.dispose();
    this.trace = null;
    this.meeting?.dispose();
    this.meeting = null;
    this.riders?.forEach((rider) => rider.dispose());
    this.riders = null;
    this.done = this.leave = null;
    this.heart.hide();
    this.orbit.enabled = true;
  }

  private pin(i: 0 | 1) {
    if (this.stops[i] || !this.round?.couple) return;
    const place = i ? this.round.b : this.round.a, mark = new Mark(place, i ? PAPER.birdB : PAPER.birdA, this.shared, !this.calm);
    this.stage.scene.add(mark.mesh);
    this.stops[i] = { at: toVec3(place.lat, place.lng, 1.002), mark, tag: new Tag(this.stage.container, this.names[i], css.tag) };
  }

  /** Side of the square between the panels that the whole globe has to fit into. */
  private square({ top, bottom, right }: Layout) {
    const width = Math.max(80, this.stage.width - right), height = Math.max(80, this.stage.height - top - bottom);
    return Math.min(width, height - (this.riders && !this.meeting ? 2 * CROWD * growth(width, height) : 0));
  }

  /** Distance from which a cap of this radius fills the given share of the free area. */
  private distanceFor(radius: number, share: number) {
    const fit = (HALF * this.square(this.target) * share) / this.stage.height;
    return clamp(Math.cos(radius) + Math.sin(radius) / fit, CLOSEST, this.home);
  }
  private get home() { return 1.04 / Math.sin(Math.atan((HALF * this.square(this.target)) / this.stage.height)); }

  private applyLayout() {
    const { top, bottom, right } = this.layout, { stage } = this;
    // The stage only knows panels above and below; with the square between them its zoom limits are right beside a column too.
    const extra = Math.max(0, (stage.height - top - bottom - this.square(this.layout)) / 2);
    stage.setInsets(top + extra, bottom + extra);
    stage.camera.setViewOffset(stage.width, stage.height, right / 2, (bottom - top) / 2, stage.width, stage.height);
  }

  private frame = (dt: number, time: number) => {
    this.leave?.();
    this.leave = null;
    const { orbit, stage, layout, target, shared, meeting } = this, camera = stage.camera;
    const glide = this.calm ? 1000 : 8;
    this.layout = { top: damp(layout.top, target.top, glide, dt), bottom: damp(layout.bottom, target.bottom, glide, dt), right: damp(layout.right, target.right, glide, dt) };
    this.applyLayout();
    orbit.update(dt);
    if (this.look && !meeting && !orbit.flying) {
      if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0) orbit.flyTo(this.round!.view.at, this.home, 0.85); }
      else { orbit.enabled = true; orbit.fitGlobe = !this.round?.view.span; }
    }

    const width = stage.width - this.layout.right, distance = camera.position.length();
    shared.uPixel.value = ((2 * HALF * (distance - 1)) / stage.height) * growth(width, stage.height - this.layout.top - this.layout.bottom);
    const view: Vec3 = [camera.position.x / distance, camera.position.y / distance, camera.position.z / distance], side = rotateAround(view, [0, 1, 0], -0.8);
    shared.uSun.value.set(side[0], side[1] + 0.55, side[2]).normalize();
    this.evening.update(width / 2, stage.height - stage.centerY, (Math.tan(Math.asin(1 / distance)) / HALF) * (stage.height / 2), stage.renderer.getPixelRatio(), width, stage.height);

    if (meeting) {
      this.since += dt;
      meeting.update(dt, camera, this.front);
      if (meeting.marked) { this.pin(0); this.pin(1); }
      if (meeting.over && this.done) {
        const done = this.done;
        this.done = null;
        orbit.enabled = true;
        done();
      }
    }
    this.riders?.forEach((rider) => rider.update(dt, camera));
    this.heart.update(dt, time, camera, this.front, meeting?.hold(this.front) ?? null);
    this.trace?.update(dt);
    this.placeTags(dt, width);
    if (this.crosshair) this.crosshair.style.transform = `translate(${width / 2}px, ${stage.centerY}px) translate(-50%, -50%)`;
  };

  /**
   * The same place on the screen, but nearer than any part of the globe: things that stand
   * upright there are never cut by the ground. `scale` makes up for the shorter distance.
   */
  private front = (point: Vec3, gap = 0) => {
    const c = this.stage.camera.position, d: Vec3 = [point[0] - c.x, point[1] - c.y, point[2] - c.z];
    const scale = Math.min(1, (c.length() - 1.06 - gap) / Math.hypot(...d));
    return { at: [c.x + d[0] * scale, c.y + d[1] * scale, c.z + d[2] * scale] as Vec3, scale, hidden: this.stage.project(point).hidden };
  };

  private placeTags(dt: number, width: number) {
    const { stage, round, meeting } = this;
    if (!round) return;
    const points = this.stops.map((stop) => stop && stage.project(stop.at));
    this.stops.forEach((stop, i) => {
      if (!stop) return;
      stop.mark.update(dt);
      let p = points[i]!, side = 1;
      if (meeting) {
        // The name stands on the far side of the city; a city behind the horizon is named where its way comes into sight.
        const middle = toVec3(round.middle.lat, round.middle.lng);
        for (let k = 1; p.hidden && k <= 24; k++) p = stage.project(slerp(stop.at, middle, k / 24));
        side = stage.project(slerp(stop.at, middle, 0.3)).y > p.y ? -1 : 1;
      } else if (points[1 - i]) side = p.y < points[1 - i]!.y || (p.y === points[1 - i]!.y && i === 0) ? -1 : 1;
      else if (this.heart.at) {
        // Never in front of the heart.
        const tip = stage.project(toVec3(this.heart.at.lat, this.heart.at.lng));
        if (Math.abs(tip.x - p.x) < 72 && tip.y > p.y && tip.y - p.y < 92) side = -1;
      }
      stop.tag?.place(p.x, p.y, side, width, !p.hidden && (!meeting || meeting.named), dt);
    });
    if (!this.away) return;
    const a = stage.project(this.away.from), b = stage.project(this.away.to), low = a.y > b.y ? a : b, wide = Math.abs(a.x - b.x) > 70;
    // Beside the tie when it is long enough, otherwise below the lower end.
    const x = wide ? (a.x + b.x) / 2 : low.x, y = wide ? (a.y + b.y) / 2 : low.y;
    this.away.tag.place(x, y, 1, width, Boolean(meeting?.known) && !a.hidden && !b.hidden, dt);
  }
}
