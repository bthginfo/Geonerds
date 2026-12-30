import { HALF_DAY } from "./dial";
import { dayFilm, guessShot, halfShot, racePace, type Film, type Shot } from "./film";
import { bloomed, paintHandles, paintPane, paintPetals, paintPegs, paintSeam } from "./frame";
import { trueHoop, uprightHoop } from "./hoop";
import { showPlan, type Layout } from "./layout";
import { smooth } from "./light";
import type { Place } from "./places";
import type { Round } from "./rounds";
import { free, makeScenery, warm, type Ground, type Scenery } from "./scenery";
import { Still } from "./still";
import { FULL_DAY } from "./sun";
import { makeWreathPictures, type WreathPictures } from "./wreath";

/**
 * Runs the picture. The page tells it which round it is and where the player
 * turns the wreath; it draws, moves the paper labels and says when the real day
 * is over. Nothing here goes through React while something moves.
 */

export interface Label { x: number; y: number; /** Null as long as there is nothing to tell. */ minutes: number | null; name: boolean }
export interface Events {
  /** Called for every frame in which a label changed. */
  labels: (labels: readonly Label[]) => void;
  /** Another flower opened during the real day; how many are open. */
  bloom: (count: number) => void;
  /** The real day is over. */
  rest: () => void;
}

const FADE = 340;
const MAX_SHEET = 1500;
/** A place on no map: the search round must not give its city away by its landscape. */
const NOWHERE: Ground = { land: "lake", extras: [], seed: "nowhere" };
type Mode = "ask" | "show" | "rest";
const groundOf = (place: Place): Ground => ({ land: place.land, extras: place.extras ?? [], seed: place.id });

export class SunEngine {
  private readonly ctx: CanvasRenderingContext2D | null;
  private layout: Layout | null = null;
  private scale = 1;
  private pictures: WreathPictures | null = null;
  private round: Round | null = null;
  private lands: Scenery[] = [];
  private ready: { key: string; layout: Layout; lands: Scenery[] } | null = null;
  private mode: Mode = "ask";
  private guess = HALF_DAY;
  /** What the wreath shows: it glides to the guess when that jumps. */
  private shown = HALF_DAY;
  private held = false;
  private film: Film | null = null;
  private race: ReturnType<typeof racePace> | null = null;
  private startedAt = 0;
  private petalsAt = Infinity;
  private blooms = 0;
  private old: { image: HTMLCanvasElement; since: number } | null = null;
  private frame = 0;
  private warming = 0;
  private last = 0;
  private time = 0;
  private dirty = true;
  private lastLabels = "";
  private readonly stills = [new Still(), new Still()] as const;
  /** Without motion everything is drawn once, in its final state. */
  reduced = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly events: Events) { this.ctx = canvas.getContext("2d"); }

  /** Shows a round on this screen. A new round starts afresh, and the picture before it fades away on top; the same round only takes its new size. */
  place(round: Round, layout: Layout, ratio: number) {
    const fresh = this.round?.key !== round.key, resized = this.layout !== layout || this.scale !== ratio;
    if (!fresh && !resized) return;
    if (fresh && this.round && !this.reduced) this.keep();
    if (resized) {
      const width = Math.round(layout.width * ratio), height = Math.round(layout.height * ratio);
      if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; this.old = null; }
      if (!this.pictures || this.pictures.radius !== layout.radius || this.scale !== ratio) this.pictures = makeWreathPictures(layout.radius, ratio);
      this.layout = layout;
      this.scale = ratio;
      for (const still of this.stills) still.forget();
    }
    const kept = this.ready;
    this.ready = null;
    this.drop(this.lands);
    if (fresh) {
      this.round = round;
      this.mode = "ask";
      this.film = this.race = null;
      this.petalsAt = Infinity;
      this.guess = this.shown = round.kind === "find" ? round.minutes : HALF_DAY;
      this.held = false;
      this.lastLabels = "";
    }
    if (kept && kept.key === round.key && kept.layout === layout) this.lands = kept.lands;
    else { this.drop(kept?.lands); this.lands = this.build(round, this.mode !== "ask"); }
    this.warm();
    this.touch();
  }

  /** Paints the lands of a later round while nothing else happens. */
  prepare(round: Round, layout: Layout) {
    if (!this.layout || this.ready?.key === round.key) return;
    this.drop(this.ready?.lands);
    this.ready = { key: round.key, layout, lands: this.build(round, false, layout) };
    this.warm();
  }

  turn(minutes: number, held: boolean) {
    if (this.mode !== "ask") return;
    this.guess = minutes;
    this.held = held;
    if (this.reduced) this.shown = minutes;
    this.touch();
  }

  /** The answer is given: let the real day play. */
  reveal(exact: boolean) {
    const { round } = this;
    if (!round || this.mode !== "ask" || !this.layout) return;
    this.held = false;
    if (round.kind === "duel") this.race = racePace(round.minutes);
    else {
      const day = round.kind === "wreath" ? round.day : "june";
      if (round.kind === "find") { if (!this.reduced) this.keep(); this.drop(this.lands); this.lands = this.build(round, true); }
      this.film = dayFilm(round.place.lat, day, round.minutes, this.guess);
    }
    this.mode = "show";
    this.blooms = 0;
    this.startedAt = this.last = performance.now();
    this.petalsAt = exact && !this.reduced ? this.startedAt + (this.film?.duration ?? 0) - 250 : Infinity;
    if (this.reduced) this.skip();
    this.touch();
  }

  /** Straight to the end of the day. */
  skip() {
    if (this.mode !== "show") return;
    const wait = (this.film ?? this.race)?.duration ?? 0, now = performance.now();
    this.startedAt = Math.min(this.startedAt, now - wait);
    this.petalsAt = Math.min(this.petalsAt, this.petalsAt === Infinity ? Infinity : now);
    this.touch();
  }

  get playing() { return this.mode === "show"; }

  destroy() {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.warming);
    this.drop(this.lands);
    this.drop(this.ready?.lands);
    for (const still of this.stills) still.forget();
    this.lands = [];
    this.ready = this.old = null;
  }

  private drop(lands?: Scenery[]) { lands?.forEach(free); }

  /** Paints the evening and the night of the lands bit by bit while nothing else happens. */
  private warm() {
    window.clearTimeout(this.warming);
    this.warming = window.setTimeout(() => { if ([...this.lands, ...(this.ready?.lands ?? [])].some(warm)) this.warm(); }, 24);
  }

  private keep() {
    if (!this.canvas.width || !this.lands.length) return;
    const image = document.createElement("canvas");
    image.width = this.canvas.width;
    image.height = this.canvas.height;
    image.getContext("2d")?.drawImage(this.canvas, 0, 0);
    this.old = { image, since: performance.now() };
  }

  private plan(round: Round, layout = this.layout!) {
    if (round.kind !== "duel") return showPlan(layout, trueHoop(round.place.lat, round.minutes, round.kind === "wreath" ? round.day : "june"));
    // Both halves keep the whole upright wreath in view, wherever their horizons end up.
    const { zoom, horizon } = showPlan(layout, uprightHoop(HALF_DAY));
    return { zoom, horizon };
  }

  private build(round: Round, answered: boolean, layout = this.layout!): Scenery[] {
    const R = layout.radius, { zoom, horizon } = this.plan(round, layout);
    const wide = layout.width / 2 / (R * zoom) + 0.12, reach = Math.max((layout.height - layout.y) / R + 1, (layout.height - horizon) / (R * zoom) + (round.kind === "duel" ? 1 : 0));
    const grounds: Ground[] = round.kind === "duel" ? round.places.map(groundOf) : [round.kind === "find" && !answered ? NOWHERE : groundOf(round.place)];
    const scale = Math.min(this.scale, Math.max(0.8, MAX_SHEET / (2 * wide * R)));
    return grounds.map((ground) => makeScenery(ground, { radius: R, wide, scale, reach }));
  }

  private touch() {
    this.dirty = true;
    if (!this.frame) this.frame = requestAnimationFrame(this.step);
  }

  private readonly step = (now: number) => {
    this.frame = 0;
    const passed = Math.min(64, now - this.last), busy = this.mode === "show" || this.old !== null || this.held || Math.abs(this.guess - this.shown) > 0.5 || now < this.petalsAt + 2700 && this.petalsAt !== Infinity;
    // Clouds and rays drift at half the pace of a hand.
    if (!this.dirty && !busy && passed < 32) { this.frame = requestAnimationFrame(this.step); return; }
    this.last = now;
    this.dirty = false;
    if (!this.reduced) this.time += passed / 1000;
    const gap = this.guess - this.shown;
    this.shown = Math.abs(gap) < 0.5 || this.reduced ? this.guess : this.shown + gap * (1 - Math.exp(-passed / (this.held && Math.abs(gap) < 60 ? 22 : 65)));
    this.paint(now);
    if (!this.reduced || busy) this.frame = requestAnimationFrame(this.step);
  };

  private paint(now: number) {
    const { ctx, layout, pictures, round } = this;
    if (!ctx || !layout || !pictures || !round || !this.lands.length) return;
    const since = now - this.startedAt, length = (this.film ?? this.race)?.duration ?? 0, over = this.mode === "show" && since >= length;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (round.kind === "duel") this.paintDuel(ctx, layout, pictures, round, since);
    else this.paintOne(ctx, layout, pictures, round, since, now);
    if (this.old) {
      const fade = 1 - (now - this.old.since) / FADE;
      if (fade <= 0) this.old = null;
      else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = smooth(fade); ctx.drawImage(this.old.image, 0, 0); ctx.globalAlpha = 1; }
    }
    if (over) { this.mode = "rest"; this.events.rest(); }
  }

  private paintOne(ctx: CanvasRenderingContext2D, layout: Layout, pictures: WreathPictures, round: Exclude<Round, { kind: "duel" }>, since: number, now: number) {
    const shot: Shot = this.film ? this.film.at(this.mode === "rest" ? this.film.duration : since) : guessShot(this.shown);
    const { zoom: end, horizon: down } = this.plan(round), R = layout.radius, zoom = 1 + (end - 1) * shot.moved;
    const up = layout.y - Math.cos((Math.PI * (this.film ? this.guess : this.shown)) / FULL_DAY) * R, horizon = up + (down - up) * shot.moved;
    const state = this.film ? (this.mode === "rest" ? `${round.key} told` : null) : this.shown === this.guess ? `${round.key} ${this.shown}` : null;
    ctx.setTransform(this.scale * zoom, 0, 0, this.scale * zoom, 0, 0);
    paintPane(ctx, { clip: null, width: layout.width / zoom, height: layout.height / zoom, x: layout.x / zoom, land: layout.x / zoom, horizon: horizon / zoom, scenery: this.lands[0], pictures, shot, time: this.time, aurora: round.minutes === 0 && this.film ? shot.moved : 0, still: this.stills[0], state });
    if (round.kind === "wreath") {
      if (this.film) paintPegs(ctx, this.guess, shot.hoop, layout.x / zoom, horizon / zoom, R);
      else paintHandles(ctx, this.shown, layout.x, horizon, R, this.held);
    }
    if (this.petalsAt < now) paintPetals(ctx, (now - this.petalsAt) / 1000, layout.x / zoom, (horizon - (shot.hoop.slope * shot.hoop.level + shot.hoop.lift) * R * zoom) / zoom, R);
    this.label([{ x: layout.x, y: layout.y + (layout.labelY - layout.y) * shot.moved, minutes: this.film ? shot.counted : this.guess, name: this.film !== null }]);
    if (this.film && this.mode === "show") this.ring(bloomed(shot));
  }

  private paintDuel(ctx: CanvasRenderingContext2D, layout: Layout, pictures: WreathPictures, round: Extract<Round, { kind: "duel" }>, since: number) {
    const { race } = this, { zoom: end, horizon: down } = this.plan(round), R = layout.radius;
    const moved = race ? smooth(this.mode === "rest" ? 1 : since / 420) : 0, zoom = 1 + (end - 1) * moved, y = layout.y + (down - layout.y) * moved;
    const minutes = ([0, 1] as const).map((side) => (race ? race.at(this.mode === "rest" ? race.duration : since, side) : 0));
    ctx.setTransform(this.scale * zoom, 0, 0, this.scale * zoom, 0, 0);
    const width = layout.width / zoom, height = layout.height / zoom, x = layout.x / zoom;
    minutes.forEach((light, side) => {
      const shot = halfShot(light), horizon = y / zoom + shot.hoop.level * R;
      paintPane(ctx, { clip: side ? [x, width] : [0, x], width, height, x, land: x + (side ? 0.5 : -0.5) * x, horizon, scenery: this.lands[side], pictures, shot, time: this.time, aurora: 0, still: this.stills[side], state: this.mode === "show" ? null : `${round.key} ${this.mode}` });
    });
    paintSeam(ctx, x, height);
    const line = layout.side ? layout.labelY : (layout.y - R * 1.46) * (1 - moved) + layout.labelY * moved;
    this.label(minutes.map((light, side) => ({ x: layout.width * (side ? 0.75 : 0.25), y: line, minutes: race ? light : null, name: true })));
    if (race && this.mode === "show") this.ring(Math.round(Math.max(...minutes) / 60));
  }

  private ring(count: number) {
    if (count > this.blooms) this.events.bloom(count);
    this.blooms = count;
  }

  private label(labels: readonly Label[]) {
    const text = labels.map(({ x, y, minutes, name }) => `${x.toFixed(1)},${y.toFixed(1)},${minutes === null ? "" : Math.round(minutes)},${name}`).join(";");
    if (text === this.lastLabels) return;
    this.lastLabels = text;
    this.events.labels(labels);
  }
}
