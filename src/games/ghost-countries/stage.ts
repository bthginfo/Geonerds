import { animate } from "@/components/season/sparks";
import type { Spot } from "@/games/jigsaw/region";
import { aimAt } from "./aim";
import { around, contains, grown } from "./boxes";
import { ease, hold, MAX_ZOOM, reveal, toScreen, zoomAt, type Size, type View } from "./camera";
import type { ChipKind } from "./chips";
import { Haunt } from "./haunt";
import { Lantern } from "./lantern";
import { MapLayers } from "./layers";
import { answerView, buttonsOf, clearOf, creditOf, frameOf, shrink, startView, type Layout } from "./layout";
import { Names } from "./names";
import type { Mark, Marks } from "./night-map";
import { drawFlash, drawStar, outline, type Flash } from "./overlay";
import type { Land } from "./plane";
import { listenTo } from "./pointer";
import { clamp, type Scene } from "./scene";
import { seaOf, skyPanel, type Panel } from "./sky";
import { Swarm } from "./swarm";
import type { Tap } from "./turn";

/** The picture of the game on one canvas: the night map, the lantern, the ghost and the names of what was tapped. */

export interface StageOptions {
  /** No flights, no waves, no flicker. */
  calm: boolean;
  nameOf: (code: string) => string;
  onPick: (code: string) => void;
  /** A tap between small countries brought the map closer instead of costing a try. */
  onZoomed: () => void;
  /** The map stands still again. */
  onSettled: () => void;
  onTickle: () => void;
}

/** How a round stands. */
export interface Status {
  taps: number;
  last: Tap | null;
  found: readonly string[];
  wrong: readonly string[];
  also: readonly string[];
  end: "home" | "lost" | null;
  /** Oil in the lantern, from 0 to 1. */
  oil: number;
  /** Shows the countries that are still missing. */
  hint: boolean;
}

const FRESH: Status = { taps: 0, last: null, found: [], wrong: [], also: [], end: null, oil: 1, hint: false };
const NO_MARKS: Marks = new Map();
/** Height of the answer until the first one was measured. */
const DOCK = 236;
/** Seconds in which one map gives way to the next, and in which a flash fades. */
const CHANGE = 0.38, FLASH = 0.75;

export class GhostStage {
  private scene: Scene | null = null;
  private layers: MapLayers | null = null;
  private old: { layers: MapLayers; view: View; age: number } | null = null;
  private haunt: Haunt | null = null;
  private swarm: Swarm | null = null;
  private homes: Land[] = [];
  private layout: Layout | null = null;
  private size: Size = { width: 1, height: 1 };
  private ratio = 1;
  private panel: Panel | null = null;
  private sea: CanvasGradient | null = null;
  private base: View = { k: 0.1, cx: 0, cy: 0 };
  private view: View = this.base;
  private goal: View = this.base;
  private readonly lantern = new Lantern();
  private status = FRESH;
  private marks = NO_MARKS;
  private flashes: Flash[] = [];
  private dock = DOCK;
  /** The country under the pointer or the pressed finger, and the one the keyboard is on. */
  private aimed: string | null = null;
  private focused: string | null = null;
  private pointer: { at: Spot; touch: boolean; fresh: boolean } | null = null;
  private rested = 0;
  private told = false;
  private time = 0;
  private readonly names: Names;
  private readonly stops: (() => void)[];

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: StageOptions) {
    this.names = new Names(getComputedStyle(canvas).fontFamily || "sans-serif", options.nameOf);
    this.stops = [
      animate(canvas, (ctx, width, height, dt) => this.frame(ctx, { width, height }, dt)),
      listenTo(canvas, {
        move: (at, pressed, touch) => { this.focused = null; this.pointer = { at, touch, fresh: true }; this.lantern.goal = at; if (touch && !pressed) this.aimed = null; },
        leave: () => { this.pointer = null; this.aimed = null; canvas.style.cursor = ""; },
        drag: (dx, dy) => { if (this.zoomed) this.moveTo({ ...this.goal, cx: this.goal.cx - dx / this.goal.k, cy: this.goal.cy - dy / this.goal.k }, true); },
        zoom: (factor, at) => this.moveTo(zoomAt(this.goal, factor, at, this.size, this.base), true),
        tap: (at, touch) => this.tap(at, touch),
      }),
    ];
  }

  dispose() {
    for (const stop of this.stops) stop();
    this.layers?.dispose(); this.old?.layers.dispose(); this.lantern.dispose();
    if (this.panel) this.panel.picture.width = 0;
  }

  /** The screen has a new shape. */
  arrange(size: Size, layout: Layout) {
    this.size = size;
    this.layout = layout;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.panel = skyPanel(layout, size, this.ratio);
    this.sea = null;
    if (this.scene) this.setUp();
  }

  show(scene: Scene) {
    if (this.layers) { this.old?.layers.dispose(); this.old = { layers: this.layers, view: this.view, age: 0 }; }
    this.scene = scene;
    this.layers = new MapLayers(scene.plane);
    this.homes = scene.homes.flatMap((code) => scene.plane.byCode.get(code) ?? []);
    this.haunt = new Haunt(scene, this.homes);
    this.swarm = scene.grand && !this.options.calm ? new Swarm() : null;
    this.status = FRESH;
    this.marks = NO_MARKS;
    this.names.clear();
    this.flashes = [];
    this.aimed = this.focused = null;
    if (this.layout) this.setUp();
  }

  private setUp() {
    const { scene, layout, haunt, size } = this;
    if (!scene || !layout || !haunt) return;
    this.base = this.view = this.goal = startView(scene.plane.region, this.homes, layout, size);
    haunt.settle(layout, this.base, size);
    this.told = false;
    const { map } = layout;
    if (!this.pointer || this.pointer.touch) this.lantern.goal = [map.x + map.w / 2, map.y + map.h * 0.52];
    if (!this.lantern.radius) this.lantern.at = this.lantern.goal;
    this.lantern.reach = this.reach();
    if (this.status.end) this.lookHome();
  }

  private reach() {
    const { map } = this.layout!, { end, oil } = this.status, full = clamp(92, Math.min(map.w, map.h) * 0.36, 210);
    return end === "lost" ? 0 : end === "home" ? full * 1.1 : full * (0.62 + 0.38 * oil);
  }

  /** Plays what the last tap has changed. */
  play(status: Status) {
    const { scene, haunt, layout } = this, before = this.status;
    this.status = status;
    if (!scene || !haunt || !layout || status.taps === before.taps) return;
    const { last, end } = status, { calm } = this.options, moment = { dt: 0, view: this.view, size: this.size, lamp: this.lantern.at, calm };
    const missed = end === "lost" ? scene.homes.filter((code) => !status.found.includes(code)) : [];
    this.marks = new Map<string, Mark>([
      ...status.wrong.map((code) => [code, "wrong"] as const), ...[...status.found, ...status.also].map((code) => [code, "found"] as const), ...missed.map((code) => [code, "missed"] as const),
    ]);
    const land = last && scene.plane.byCode.get(last.code);
    if (last && land) {
      this.name(last.code, last.kind === "wrong" || (last.kind === "again" && status.wrong.includes(last.code)) ? "wrong" : "right");
      if (last.kind === "found") haunt.receive(last.code, land.at, calm);
      if (last.kind === "wrong" && !end) haunt.scare(toScreen(this.view, this.size, land.at), this.nearestHome(land), moment);
      if (!calm && (last.kind === "found" || last.kind === "also")) this.flashes.push({ code: last.code, age: 0, ring: true });
    }
    this.lantern.reach = this.reach();
    if (!end) return;
    haunt.onArrive = () => {
      if (!calm) for (const home of scene.homes) this.flashes.push({ code: home, age: 0, ring: scene.homes.length < 3 });
      for (const code of missed) this.name(code, "home");
    };
    haunt.goHome(end === "home", clearOf(layout, this.dock), moment);
    this.lookHome();
  }

  private nearestHome(from: Land): Spot {
    const far = ({ at: [x, y] }: Land) => Math.hypot(x - from.at[0], y - from.at[1]), open = this.homes.filter((land) => !this.status.found.includes(land.code!));
    return open.reduce((best, land) => (far(land) < far(best) ? land : best), open[0] ?? from).at;
  }

  /** Brings the countries of the answer into the part of the map that the answer leaves free. */
  private lookHome() {
    const { layout, scene } = this;
    if (!layout || !scene) return;
    const whole = around(this.homes, 1, true), box = scene.spot ? grown(whole, scene.spot.at) : whole;
    this.goal = answerView(this.goal, box, layout, this.dock, this.size);
    this.lantern.goal = toScreen(this.goal, this.size, [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2]);
    this.pointer = null;
  }

  /** The answer covers this much of the lower edge. */
  setDock(height: number) {
    if (Math.abs(height - this.dock) < 2) return;
    this.dock = height;
    if (this.status.end) this.lookHome();
  }

  private name(code: string, kind: ChipKind) {
    const land = this.scene?.plane.byCode.get(code);
    if (land) this.names.add(land, kind);
  }

  get zoomed() { return this.goal.k > this.base.k * 1.02; }

  zoomBy(factor: number) {
    if (!this.layout) return;
    const { map } = this.layout, at = this.placeOf(this.focused) ?? [map.x + map.w / 2, map.y + map.h / 2];
    this.moveTo(zoomAt(this.goal, factor, at, this.size, this.base), false);
  }

  private moveTo(view: View, direct: boolean) {
    if (!this.scene || !this.layout) return;
    this.goal = hold(view, frameOf(this.scene.plane.region), this.layout.map, this.size, this.base);
    // Under a finger the map has to follow without delay.
    if (direct) this.view = this.goal;
    this.told = false;
  }

  /** Lights up a country for the keyboard. */
  focus(code: string | null) {
    this.focused = code;
    this.aimed = null;
    const land = code && this.scene?.plane.byCode.get(code), at = this.placeOf(code);
    if (!at || !land || !this.layout) return;
    this.pointer = null;
    this.lantern.goal = at;
    if (this.zoomed) this.goal = reveal(this.goal, [land.at, land.at], shrink(this.layout.map, 40), this.size);
  }

  private placeOf(code: string | null): Spot | null {
    const land = code && this.scene?.plane.byCode.get(code);
    return land ? toScreen(this.goal, this.size, land.at) : null;
  }

  /** Where the countries are on the screen. */
  places(): ReadonlyMap<string, Spot> {
    return new Map([...(this.scene?.plane.byCode ?? [])].map(([code, land]) => [code, toScreen(this.goal, this.size, land.at)]));
  }

  private tap(at: Spot, touch: boolean) {
    const { scene, haunt, layout } = this;
    if (!scene || !haunt || !layout) return;
    const canZoom = this.view.k < this.base.k * MAX_ZOOM * 0.8;
    const aim = contains(layout.map, at) ? aimAt(scene.plane, this.view, this.size, at, { touch, canZoom }) : { kind: "none" as const };
    if (haunt.covers(at, this.view, this.size) && !(aim.kind === "pick" && scene.homes.includes(aim.ccn3))) { haunt.tickle(); this.options.onTickle(); return; }
    if (aim.kind === "zoom") {
      this.moveTo(zoomAt(this.view, aim.factor, at, this.size, this.base), false);
      this.options.onZoomed();
    } else if (aim.kind === "pick") this.choose(aim.ccn3);
  }

  /** A country was meant: an answer while the ghost waits, afterwards only a question for its name. */
  choose(code: string) {
    if (!this.status.end) { this.options.onPick(code); return; }
    const land = this.scene?.plane.byCode.get(code);
    if (land) this.names.ask(land);
  }

  private look() {
    const { pointer, scene, layout } = this;
    if (!pointer?.fresh || !scene || !layout) return;
    pointer.fresh = false;
    const over = contains(layout.map, pointer.at) && !this.haunt?.covers(pointer.at, this.view, this.size);
    const aim = over ? aimAt(scene.plane, this.view, this.size, pointer.at, { touch: false, canZoom: false }) : null;
    this.aimed = aim?.kind === "pick" ? aim.ccn3 : null;
    this.canvas.style.cursor = this.aimed ? "pointer" : "";
  }

  private frame(ctx: CanvasRenderingContext2D, size: Size, dt: number) {
    const { scene, layers, layout, haunt, lantern, panel, ratio } = this, { calm } = this.options;
    this.sea ??= seaOf(ctx, size);
    ctx.fillStyle = this.sea;
    ctx.fillRect(0, 0, size.width, size.height);
    if (!scene || !layers || !layout || !haunt) return;
    this.time += dt;
    const { k, cx, cy } = this.view;
    this.view = calm ? this.goal : ease(this.view, this.goal, dt);
    const { view } = this;
    this.rested = view.k === k && view.cx === cx && view.cy === cy ? this.rested + dt : 0;
    const still = this.rested > 0.12;
    this.look();
    lantern.carry(dt, calm);
    layers.prepare(view, size, ratio, this.marks, still);

    if (this.old && (this.old.age += calm ? 1 : dt / CHANGE) >= 1) { this.old.layers.dispose(); this.old = null; }
    if (this.old) { ctx.globalAlpha = 1 - this.old.age; for (const which of ["night", "marks"] as const) this.old.layers.draw(ctx, which, this.old.view, size); ctx.globalAlpha = this.old.age; }
    layers.draw(ctx, "night", view, size);
    lantern.draw(ctx, layers, view, size, ratio, calm);
    layers.draw(ctx, "marks", view, size);
    ctx.globalAlpha = 1;

    const ground = { plane: scene.plane, view, size, ratio };
    this.flashes = this.flashes.filter((flash) => (flash.age += dt / FLASH) < 1);
    for (const flash of this.flashes) drawFlash(ctx, ground, flash);
    if (this.status.hint && !this.status.end) {
      const beat = calm ? 1 : 0.72 + 0.28 * Math.sin(this.time * 4);
      for (const code of scene.homes) if (!this.status.found.includes(code)) outline(ctx, ground, code, `rgba(255,226,150,${beat.toFixed(2)})`, 3, `rgba(255,214,130,${(beat * 0.3).toFixed(2)})`);
    }
    if (this.aimed && this.aimed !== this.focused) outline(ctx, ground, this.aimed, "#ffe6ad", 2.2, "rgba(255,230,173,.14)");
    if (this.focused) { outline(ctx, ground, this.focused, "#150b33", 6); outline(ctx, ground, this.focused, "#ffffff", 3, "rgba(255,255,255,.16)"); }

    if (panel) ctx.drawImage(panel.picture, panel.x, panel.y, panel.width, panel.height);
    if (this.swarm) { this.swarm.draw(ctx, dt, haunt.place(view, size)); if (this.swarm.gone) this.swarm = null; }
    haunt.draw(ctx, { dt, view, size, lamp: lantern.at, calm });
    this.drawNames(ctx, size, layout, dt, still);
    if (still && !this.told) { this.told = true; this.options.onSettled(); }
  }

  private drawNames(ctx: CanvasRenderingContext2D, size: Size, layout: Layout, dt: number, still: boolean) {
    const { haunt, scene, view, goal, status: { end } } = this, home = haunt?.atHome ?? false, star = home && scene?.spot ? scene.spot : null;
    if (star) drawStar(ctx, toScreen(view, size, star.at));
    this.names.draw(ctx, {
      view, goal, size, dt, still, star, calm: this.options.calm, which: !end ? "latest" : home ? "all" : "wrong", bounds: end ? clearOf(layout, this.dock) : layout.map, avoid: [buttonsOf(layout), creditOf(layout)],
      faces: (at) => (home ? haunt!.faces(at, size).map(({ at: [x, y], r }) => ({ x: x - r * 1.1, y: y - r * 0.7, w: r * 2.2, h: r * 1.7 })) : []),
    });
  }
}
