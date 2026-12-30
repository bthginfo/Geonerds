import * as THREE from "three";
import { Earth, Stars } from "@/components/globe/earth";
import type { GlobeSceneHandle } from "@/components/globe/globe-host";
import { clamp, damp, toVec3, wrapLng, type Vec3 } from "@/components/globe/math";
import { Orbit } from "@/components/globe/orbit";
import { Stage } from "@/components/globe/stage";
import { sound } from "@/lib/sound";
import { bordersMesh, loadBorders } from "./borders";
import { frameGroup } from "./framing";
import { Lanterns } from "./lanterns";
import { NameTags, type NameTag } from "./name-tags";
import type { Evening, SunsetRound } from "./run";
import { Crescent, skyMesh } from "./sky";
import { lanternSound } from "./sounds";
import { sunAt } from "./sun";
import { SunsetLine } from "./sunset-line";

const RAD = Math.PI / 180;
/** Heights of the lanterns in pixels on a small phone; larger pictures get larger ones. */
const SIZE = { waiting: 52, burning: 96, kept: 40, missed: 25, small: 17 };
/** A lantern of size one: up to its ring, down to the front of its foot, and half its width. */
const SHAPE = { tall: 1.24, foot: 0.13, half: 0.36 };
/** Fingers may miss a lantern by this many pixels. */
const FINGER = 30;

export interface Frame { left: number; top: number; right: number; bottom: number }
interface Options {
  container: HTMLElement;
  evenings: Evening[];
  reduced: boolean;
  /** Thin lines between the countries. */
  borders: boolean;
  /** A lantern on the map was chosen. */
  onPick: (city: string) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}
/** A way for the sunset line: gliding with a soft start and end, or creeping at one speed. */
interface Move { from: number; to: number; seconds: number; passed: number; creep: boolean; done?: () => void }

/** Everything that is drawn. React only calls these methods and never touches three.js. */
export class SunsetScene implements GlobeSceneHandle {
  readonly ready: Promise<void>;
  readonly orbit: Orbit;
  private readonly stage: Stage;
  private readonly earth: Earth;
  private readonly stars = new Stars(900);
  private readonly moon = new Crescent();
  private readonly line: SunsetLine;
  private readonly lanterns: Lanterns;
  private readonly tags: NameTags;
  private readonly index: Map<string, number>;
  private readonly places: Vec3[];
  private readonly reduced: boolean;
  private frameNow: Frame | null = null;
  private frameGoal: Frame | null = null;
  /** The moment shown on the globe. */
  private now: number;
  private move: Move | null = null;
  /** Evenings before this one have their lantern. */
  private lit = 0;
  private asked: SunsetRound | null = null;
  /** Lanterns that can be chosen right now. */
  private open: string[] = [];
  private hero = -1;
  /** Answered so far, with the lantern of each question and whether the pick was right. */
  private readonly kept = new Map<number, boolean>();
  private started = false;
  private turning = 0;
  private blocked = false;
  private look = 0;
  private press: { x: number; y: number; at: number } | null = null;
  private disposed = false;
  /** Half the picture in pixels, for lines of a constant width. */
  private readonly half = new THREE.Vector2(1, 1);

  constructor(private readonly options: Options) {
    const { container, evenings, reduced } = options;
    this.reduced = reduced;
    this.stage = new Stage({ container, onFrame: this.frame, onContextLost: options.onContextLost, onContextRestored: options.onContextRestored });
    this.earth = new Earth(this.stage.renderer, { segments: 128, night: 1 });
    this.line = new SunsetLine(this.earth.sun);
    this.lanterns = new Lanterns(evenings.map(({ city }) => city), this.earth.sun, reduced);
    this.index = new Map(evenings.map(({ city }, i) => [city.en, i]));
    this.places = evenings.map(({ city }) => toVec3(city.lat, city.lng, 1.001));
    this.tags = new NameTags(this.stage.container);
    this.stage.scene.add(skyMesh(), this.stars.points, this.moon.mesh, this.earth.group, this.line.mesh, this.lanterns.group);
    this.orbit = new Orbit(this.stage, { lat: 10, lng: 170 });
    this.now = evenings[0].at - 60_000;
    this.ready = Promise.all([this.earth.ready, options.borders ? this.addBorders() : null]).then(() => undefined);
    const canvas = this.stage.renderer.domElement;
    canvas.addEventListener("pointerdown", this.pressed);
    canvas.addEventListener("pointerup", this.released);
    canvas.addEventListener("pointermove", this.hovered);
    this.stage.start();
  }

  /** The part of the page that no panel covers, in page pixels. */
  setFrame(page: Frame) {
    const box = this.stage.container.getBoundingClientRect(), frame = { left: page.left - box.left, top: page.top - box.top, right: page.right - box.left, bottom: page.bottom - box.top };
    this.frameGoal = frame;
    if (!this.frameNow || this.reduced) { this.frameNow = { ...frame }; this.applyFrame(); }
  }

  /** Turns to the next question. The time starts once the globe stands still; without `seconds` the line waits. */
  ask(round: SunsetRound, { tags, seconds, onOver }: { tags: NameTag[] | null; seconds: number | null; onOver: () => void }) {
    this.clearQuestion();
    this.asked = round;
    this.line.heat = 0;
    const travel = this.reduced || !this.started ? 0 : 1.25;
    this.started = true;
    this.orbit.flyTo(round.view, this.fit(), travel);
    this.glide(round.from, Math.min(travel, 0.95), () => {
      if (seconds) this.move = { from: round.from, to: round.at, seconds, passed: 0, creep: true, done: onOver };
    });
    if (tags) {
      this.open = round.options.map((c) => c.en);
      for (const c of round.options) this.lanterns.set(this.at(c.en), { size: this.px(SIZE.waiting), lit: 0, pool: 0 });
      this.tags.show(tags);
    }
  }

  /** Lets the sun set in the right city and lights its lantern. */
  reveal(round: SunsetRound, good: boolean, tags: NameTag[], done: () => void) {
    this.asked = round;
    this.started = true;
    this.open = [];
    this.line.heat = 0;
    for (const c of round.options) this.lanterns.set(this.at(c.en), { size: this.px(SIZE.waiting), lit: 0, pool: 0 });
    const hero = this.at(round.answer.en), way = Math.abs(round.at - this.now) / 3_600_000;
    this.hero = hero;
    const seconds = this.reduced ? 0 : clamp(0.35 + way * 0.62, 0.35, 1.25);
    this.closeUp(round, hero, good, this.reduced ? 0 : seconds + 0.55);
    this.tags.show(tags.map((tag) => ({ ...tag, tone: "plain" as const, note: undefined })));
    this.glide(round.at, seconds, () => {
      this.lanterns.light(hero, { size: this.px(good ? SIZE.burning : SIZE.waiting), pool: good ? 1.3 : 0.7 });
      this.kept.set(hero, good);
      if (good) lanternSound.light(this.kept.size - 1);
      this.tags.show(tags);
      done();
    });
  }

  /** Gives a scene that had to be loaded again the lanterns of the questions so far. */
  restore(before: { city: string; good: boolean }[]) {
    for (const { city, good } of before) { this.kept.set(this.at(city), good); this.keep(this.at(city), good); }
  }

  /** Every lantern burns, and the Earth turns once in front of the night. */
  finale() {
    this.clearQuestion();
    this.move = null;
    this.line.mesh.visible = false;
    for (let i = this.lit; i < this.places.length; i++) this.lightSmall(i);
    this.lit = this.places.length;
    this.turning = 1;
    this.orbit.flyTo({ lat: 16, lng: this.orbit.lng }, this.fit(), 1.6);
    lanternSound.finale();
  }

  /** Numbers for the performance budget. */
  stats() { const { render, memory } = this.stage.renderer.info; return { calls: render.calls, triangles: render.triangles, textures: memory.textures }; }
  /** Where a city stands on screen, for tests in the browser. */
  spot(city: string) { return this.stage.project(this.places[this.at(city)]); }

  dispose() {
    this.disposed = true;
    const canvas = this.stage.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.pressed);
    canvas.removeEventListener("pointerup", this.released);
    canvas.removeEventListener("pointermove", this.hovered);
    this.tags.dispose();
    this.orbit.dispose();
    this.earth.dispose();
    this.stage.dispose();
  }

  private at(city: string) { return this.index.get(city) ?? 0; }

  private async addBorders() {
    // The game works without them, so a failed download must not stop it.
    const lines = await loadBorders().catch(() => null);
    if (lines && !this.disposed) this.stage.scene.add(bordersMesh(lines, 1.1, this.half));
  }

  /** Lanterns of the last question: the right one stays, the others wait for their own evening. */
  private clearQuestion() {
    this.open = [];
    this.tags.show([]);
    if (this.asked) for (const c of this.asked.options) {
      const i = this.at(c.en);
      if (i !== this.hero && i >= this.lit) this.lanterns.set(i, { size: 0, lit: 0, pool: 0 });
    }
    if (this.hero >= 0) this.keep(this.hero, this.kept.get(this.hero) ?? false);
    this.hero = -1;
    this.asked = null;
  }
  private keep(i: number, good: boolean) { this.lanterns.set(i, { size: this.px(good ? SIZE.kept : SIZE.missed), lit: 1, pool: good ? 0.8 : 0.35 }); }

  private glide(to: number, seconds: number, done: () => void) {
    if (seconds > 0) { this.move = { from: this.now, to, seconds, passed: 0, creep: false, done }; return; }
    this.move = null;
    this.setNow(to, false);
    done();
  }

  private setNow(now: number, sounding: boolean) {
    this.now = now;
    const { evenings } = this.options;
    while (this.lit < evenings.length && evenings[this.lit].at <= now) {
      // The city of the question has its own moment.
      const waiting = this.asked?.options.some((c) => c.en === evenings[this.lit].city.en);
      if (!waiting && !this.kept.has(this.lit)) { this.lightSmall(this.lit); if (sounding) lanternSound.spark(this.lit); }
      this.lit++;
    }
  }
  private lightSmall(i: number) {
    if (!this.kept.has(i)) this.lanterns.light(i, { size: this.px(SIZE.small), pool: 0 });
  }

  private px(size: number) {
    const f = this.frameGoal, side = f ? Math.min(f.right - f.left, f.bottom - f.top) : 390;
    return size * clamp(side / 390, 0.8, 1.5);
  }

  /** Camera distance at which the Earth fills the free part; on a tall phone it may reach over the sides. */
  private fit(share = 1) {
    const f = this.frameGoal ?? { left: 0, top: 0, right: this.stage.width, bottom: this.stage.height };
    const width = f.right - f.left, height = f.bottom - f.top;
    // Lanterns at the edge stand out over the globe.
    const radius = Math.min(height * 0.455, width * 0.55) * share;
    return 1 / Math.sin(Math.atan(radius / this.focal));
  }
  private get focal() { return this.stage.height / 2 / Math.tan((this.stage.camera.fov / 2) * RAD); }

  /** Flies to where the cities of the question fill the picture, with room for their lanterns and names. */
  private closeUp(round: SunsetRound, hero: number, good: boolean, seconds: number) {
    const f = this.frameGoal ?? { left: 0, top: 0, right: this.stage.width, bottom: this.stage.height };
    const things = round.options.map((c) => {
      const i = this.at(c.en), size = this.px(i === hero && good ? SIZE.burning : SIZE.waiting);
      return { at: this.places[i], up: size * SHAPE.tall, down: size * SHAPE.foot + 40, half: Math.max(size * SHAPE.half, 56) };
    });
    const { view, distance } = frameGroup(things, { width: f.right - f.left - 20, height: f.bottom - f.top - 20, focal: this.focal }, 2, this.fit());
    this.orbit.flyTo(view, distance, seconds);
  }

  private applyFrame() {
    const f = this.frameNow;
    if (!f) return;
    const side = Math.min(f.right - f.left, f.bottom - f.top), y = (f.top + f.bottom) / 2;
    // The orbit measures the free height, so it gets a square around the middle of the free part.
    this.stage.setInsets(y - side / 2, this.stage.height - y - side / 2);
  }

  private frame = (dt: number, time: number) => {
    const { stage, orbit } = this, { camera, width, height } = stage;
    this.look -= dt;
    if (this.look <= 0) { this.look = 0.25; this.blocked = document.querySelector('[role="dialog"]') !== null; }

    if (this.frameNow && this.frameGoal) {
      const a = this.frameNow, b = this.frameGoal;
      if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.right - b.right) + Math.abs(a.bottom - b.bottom) > 0.5) {
        for (const key of ["left", "top", "right", "bottom"] as const) a[key] = damp(a[key], b[key], 7, dt);
        this.applyFrame();
      }
    }

    const m = this.move;
    if (m && !this.blocked) {
      m.passed = Math.min(m.seconds, m.passed + dt);
      const t = m.passed / m.seconds, share = m.creep ? t : t * t * (3 - 2 * t);
      this.setNow(m.from + (m.to - m.from) * share, !m.creep);
      if (m.creep) {
        const left = m.seconds - m.passed;
        this.line.heat = clamp(1 - left / 4, 0, 1) * (this.reduced ? 1 : 0.7 + 0.3 * Math.sin(m.passed * 9));
        if (left > 0 && left < 3 && Math.ceil(left) !== Math.ceil(left + dt)) sound.tick();
      }
      if (m.passed >= m.seconds) { this.move = null; m.done?.(); }
    }

    if (this.turning && !orbit.flying && !this.reduced) orbit.lng = wrapLng(orbit.lng + dt * 24);
    orbit.update(dt);
    const f = this.frameNow, dx = f ? width / 2 - (f.left + f.right) / 2 : 0;
    // The stage centres the picture between top and bottom; a panel at the side needs more.
    if (camera.view && camera.view.offsetX !== dx) camera.setViewOffset(width, height, dx, camera.view.offsetY, width, height);

    if (this.turning) {
      // For the last look the sun hides behind the Earth.
      const c = camera.position.clone().normalize();
      this.earth.setSun([-c.x, -c.y - 0.25, -c.z]);
    } else {
      const sun = sunAt(this.now);
      this.earth.setSun(toVec3(sun.lat, sun.lng));
    }
    this.half.set(width / 2, height / 2);
    this.earth.update(time);
    this.stars.update(time);
    this.lanterns.update(dt, time, camera, height);
    this.placeMoon();
    this.tags.update(dt, orbit.flying, f, (name) => {
      const i = this.index.get(name), size = i === undefined ? 0 : this.lanterns.sizeOf(i);
      return i === undefined ? null : { ...stage.project(this.places[i]), tall: size * SHAPE.tall, foot: size * SHAPE.foot, half: size * SHAPE.half };
    });
  };

  private placeMoon() {
    const f = this.frameNow;
    if (!f) return;
    const w = f.right - f.left, h = f.bottom - f.top, radius = clamp(Math.min(w, h) * 0.036, 11, 22);
    // In the upper right corner beside the round Earth.
    this.moon.place(f.right - Math.max(radius * 2, w * 0.075), f.top + Math.max(radius * 1.5, h * 0.06), radius, this.stage.width, this.stage.height);
  }

  private nearest(x: number, y: number): string | null {
    let best: string | null = null, distance = Infinity;
    for (const name of this.open) {
      const i = this.at(name), foot = this.stage.project(this.places[i]), tall = this.lanterns.sizeOf(i) * 1.1;
      if (foot.hidden) continue;
      const away = Math.hypot(x - foot.x, y - clamp(y, foot.y - tall, foot.y));
      if (away < Math.min(distance, FINGER)) { best = name; distance = away; }
    }
    return best ?? this.tags.hit(x, y, this.open);
  }
  private local(event: PointerEvent) { const box = this.stage.container.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; }
  private pressed = (event: PointerEvent) => { this.press = event.isPrimary ? { ...this.local(event), at: event.timeStamp } : null; };
  private released = (event: PointerEvent) => {
    const start = this.press, end = this.local(event);
    this.press = null;
    if (!start || Math.hypot(end.x - start.x, end.y - start.y) > 9 || event.timeStamp - start.at > 700) return;
    const name = this.nearest(end.x, end.y);
    if (name) this.options.onPick(name);
  };
  private hovered = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || event.buttons) return;
    const { x, y } = this.local(event);
    this.stage.renderer.domElement.style.cursor = this.nearest(x, y) ? "pointer" : "grab";
  };
}
