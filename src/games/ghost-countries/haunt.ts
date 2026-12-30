import { insideRings, type Spot } from "@/games/jigsaw/region";
import { toScreen, type Rect, type Size, type View } from "./camera";
import { drawFace, drawGhost, faceSize, type Mood } from "./ghost-art";
import type { Layout } from "./layout";
import type { Face, GhostShape } from "./outline";
import { perchFor, pointsOn } from "./perch";
import type { Land } from "./plane";
import { clamp, lerp, smooth, step, type Scene } from "./scene";

/** The ghost of a round: how it waits, takes fright, collects its countries and at last goes home. */

const FLIGHT = 0.95, SINKING = 0.55, FRIGHT = 0.9, ENTRANCE = 0.55;
/** After a wrong tap it looks towards its home for so long. */
const LONGING_LOOK = 3.2;
const LARGEST = 290, SMALLEST = 74, ON_ISLANDS = 46;

interface Body {
  shape: GhostShape | null;
  /** Middle of its home on the plane. */
  home: Spot;
  /** Where it waits: on the screen beside the map, or on the plane above it. */
  rest: { screen: Spot } | { plane: Spot };
  px: number;
  gaze: Spot;
  /** Where it was when it set out for home. */
  from: { at: Spot; px: number };
}

interface Leaving {
  at: number;
  good: boolean;
  arrived: boolean;
  /** Room on the map. A country larger than this takes in a smaller ghost. */
  room: Rect;
}

interface RestingFace { at: Spot; r: number }
interface Mote { from: Spot; at: Spot; way: Spot; age: number; life: number; size: number }
/** A light on its way from a country that was found to the ghost. */
interface Light { from: Spot; code: string; age: number }

export interface Moment { dt: number; view: View; size: Size; lamp: Spot; calm: boolean }

export class Haunt {
  private bodies: Body[] = [];
  private time = 0;
  private fright = 0;
  private push: Spot = [0, 0];
  private hop = 0;
  private gladUntil = 0;
  private lookUntil = 0;
  private lookAt: Spot = [0, 0];
  private lights: Light[] = [];
  private motes: Mote[] = [];
  private lit = new Set<string>();
  private leaving: Leaving | null = null;
  /** Called once when it reaches its home. */
  onArrive: (() => void) | null = null;

  constructor(private readonly scene: Scene, private readonly homes: readonly Land[]) {}

  /** Gives it its place; called again when the screen changes. */
  settle(layout: Pick<Layout, "nest" | "map" | "hint">, view: View, size: Size) {
    const { nest, map } = layout;
    const { shapes, look } = this.scene, islands = !shapes.length, inSheet = look === "sheet" || islands;
    const list: (GhostShape | null)[] = islands ? [null] : [...shapes].sort((a, b) => a.origin[0] - b.origin[0]);
    const measure = (shape: GhostShape | null) => (inSheet || !shape ? { w: 0.76, h: 1.06 } : { w: shape.width, h: shape.height });
    const homeOf = (shape: GhostShape | null, i: number): Spot => shape?.origin ?? this.homes[i]?.at ?? [0, 0];
    const one = inSheet ? [list[0]] : list;
    if (nest) {
      const cell = nest.w / one.length;
      this.bodies = one.map((shape, i) => {
        const { w, h } = measure(shape), px = Math.min(LARGEST, (cell * 0.86) / w, (nest.h * 0.84) / h);
        return this.body(shape, homeOf(shape, i), { screen: [nest.x + cell * (i + 0.5), nest.y + nest.h * 0.5] }, px);
      });
      return;
    }
    // The big one at the end may take more of the map.
    const most = Math.min(LARGEST, Math.min(map.w, map.h * 1.15) * (this.homes.length > 3 ? 0.6 : 0.46));
    const px = one.map((shape) => (shape && !inSheet ? clamp(SMALLEST, shape.km * view.k, one.length > 1 ? most * 0.8 : most) : Math.min(108, most)));
    const boxes = one.map((shape, i) => { const { w, h } = measure(shape); return { w: w * px[i], h: h * px[i] }; });
    const gap = 6, wide = boxes.reduce((sum, box) => sum + box.w, gap * (one.length - 1)), tall = Math.max(...boxes.map((box) => box.h));
    // Side by side, each measured from the middle of all.
    const places = boxes.map((box, i) => boxes.slice(0, i).reduce((sum, { w }) => sum + w + gap, box.w / 2 - wide / 2));
    const points = one.flatMap((shape, i) => pointsOn(inSheet ? null : shape, boxes[i].w, boxes[i].h).map(([x, y]): Spot => [x + places[i], y]));
    const [cx, cy] = perchFor(this.homes, points, wide, tall, view, size, layout);
    this.bodies = one.map((shape, i) => this.body(shape, homeOf(shape, i), { plane: [(cx + places[i] - size.width / 2) / view.k + view.cx, (cy - size.height / 2) / view.k + view.cy] }, px[i]));
  }

  private body(shape: GhostShape | null, home: Spot, rest: Body["rest"], px: number): Body {
    const old = this.bodies.find((body) => body.shape === shape);
    return { shape, home, rest, px, gaze: old?.gaze ?? [0, 0.4], from: old?.from ?? { at: [0, 0], px } };
  }

  /** Tapped by mistake: it only giggles. */
  tickle() { if (!this.leaving && !this.hop) { this.hop = 1; this.gladUntil = this.time + 0.9; } }

  /** A wrong country: it shrinks back from there and then looks where it belongs. */
  scare(from: Spot, home: Spot, { view, size }: Pick<Moment, "view" | "size">) {
    const body = this.bodies[0];
    if (!body) return;
    const [x, y] = this.waiting(body, view, size), away = Math.hypot(x - from[0], y - from[1]) || 1;
    this.fright = 1;
    this.push = [(x - from[0]) / away, (y - from[1]) / away];
    this.look(from, toScreen(view, size, home));
  }

  /** It looks the way the player has to go from the country just tapped. */
  private look(from: Spot, to: Spot) {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    this.lookAt = [(to[0] - from[0]) / far, (to[1] - from[1]) / far];
    this.lookUntil = this.time + FRIGHT + LONGING_LOOK;
    this.gladUntil = 0;
  }

  /** One of its countries was found: its light flies into the body. */
  receive(code: string, from: Spot, calm: boolean) {
    this.lookUntil = 0;
    if (calm) { this.lit = new Set([...this.lit, code]); this.gladUntil = this.time + 1.4; return; }
    this.lights.push({ from, code, age: 0 });
  }

  goHome(good: boolean, room: Rect, { view, size, calm }: Moment) {
    if (this.leaving) return;
    if (this.scene.look === "sheet" && this.scene.shapes.length > 1) {
      // Under the sheet there were two of them all along.
      const [sheet] = this.bodies;
      this.bodies = this.scene.shapes.map((shape) => ({ ...sheet, shape, home: shape.origin }));
    } else if (!this.scene.shapes.length && this.homes.length > 1) {
      const [sheet] = this.bodies;
      this.bodies = this.homes.map((land) => ({ ...sheet, home: land.at }));
    }
    for (const body of this.bodies) body.from = { at: this.waiting(body, view, size), px: body.px };
    this.lights = [];
    this.fright = this.hop = 0;
    this.leaving = { at: calm ? -9 : this.time, good, arrived: false, room };
  }

  get atHome() { return this.leaving?.arrived ?? false; }

  /** Is a point on the ghost while it waits? */
  covers(point: Spot, view: View, size: Size): boolean {
    if (this.leaving) return false;
    return this.bodies.some((body) => {
      const [x, y] = this.waiting(body, view, size), at: Spot = [(point[0] - x) / body.px, (point[1] - y) / body.px];
      return body.shape && this.scene.look !== "sheet" ? insideRings(body.shape.rings, at) : Math.abs(at[0]) < 0.38 && Math.abs(at[1]) < 0.52;
    });
  }

  private waiting(body: Body, view: View, size: Size): Spot {
    return "screen" in body.rest ? body.rest.screen : toScreen(view, size, body.rest.plane);
  }

  /** Where it waits on the screen. */
  place(view: View, size: Size): Spot { return this.bodies[0] ? this.waiting(this.bodies[0], view, size) : [0, 0]; }

  /** The faces of ghosts that are at home; names keep clear of them. */
  faces(view: View, size: Size): RestingFace[] { return this.bodies.flatMap((body) => this.facesOf(body, view, size)); }

  /** A ghost of several countries sleeps in the one with the most room, so that no border runs through its face. */
  private bedOf({ seams, origin, km }: GhostShape): Face | null {
    if (!seams.length) return null;
    const { at: [x, y], room } = this.homes.reduce((best, land) => (land.room > best.room ? land : best));
    return { at: [(x - origin[0]) / km, (y - origin[1]) / km], room: room / km };
  }

  private facesOf({ shape, home }: Body, view: View, size: Size): RestingFace[] {
    if (!shape) { const [x, y] = toScreen(view, size, home); return [{ at: [x, y - ON_ISLANDS * 0.62], r: ON_ISLANDS * 0.55 }]; }
    const star = this.scene.spot && toScreen(view, size, this.scene.spot.at), px = shape.km * view.k, bed = this.bedOf(shape);
    return (bed ? [bed] : shape.faces).map((face) => {
      // On the map a face is never so small that it looks like dirt, nor so large that it hides the country.
      const r = clamp(9, Math.min(faceSize(face, px), bed ? face.room * px : Infinity) * 0.9, 26), [x, y] = toScreen(view, size, [home[0] + face.at[0] * shape.km, home[1] + face.at[1] * shape.km]);
      if (!star) return { at: [x, y], r };
      // The star of the old capital must not stick in its eye.
      const dx = x - star[0], dy = y - star[1], far = Math.hypot(dx, dy) || 1, lack = Math.max(0, r * 1.2 + 10 - far);
      return { at: [x + (dx / far) * lack, y + (dy / far) * lack], r };
    });
  }

  draw(ctx: CanvasRenderingContext2D, moment: Moment) {
    const { dt, view, size, lamp, calm } = moment;
    this.time += dt;
    const { time } = this;
    this.fright = Math.max(0, this.fright - dt / FRIGHT);
    this.hop = Math.max(0, this.hop - dt / 0.55);
    this.carryLights(dt);
    if (this.leaving) { this.drawFlight(ctx, moment, this.leaving); this.drawMotes(ctx, moment, this.leaving.room.y); return; }

    const entrance = calm ? 1 : smooth(time / ENTRANCE), looking = time < this.lookUntil && this.fright < 0.4;
    const mood: Mood = this.fright > 0.25 ? "startled" : time < this.gladUntil ? "glad" : looking ? "sad" : "longing";
    this.bodies.forEach((body, i) => {
      const [rx, ry] = this.waiting(body, view, size), t = time + i * 1.9, bob = calm ? 0 : 1;
      const back = this.fright ** 2, jump = Math.sin(Math.PI * (1 - this.hop)) * (this.hop > 0 ? 1 : 0);
      const x = rx + bob * (Math.sin(t * 0.9) * body.px * 0.012) + this.push[0] * back * 20;
      const y = ry + bob * (Math.sin(t * 1.5) * body.px * 0.022) + this.push[1] * back * 14 - jump * 14 * bob + (1 - entrance) * 26;
      const goal: Spot = looking ? this.lookAt : [clamp(-1, (lamp[0] - x) / 150, 1), clamp(-1, (lamp[1] - y) / 150, 1)];
      const share = calm ? 1 : step(9, dt);
      body.gaze = [lerp(body.gaze[0], goal[0], share), lerp(body.gaze[1], goal[1], share)];
      const wink = (t * 0.27 + i * 0.4) % 1;
      drawGhost(ctx, body.shape, {
        x, y, px: body.px * (1 - 0.14 * back) * lerp(0.9, 1, entrance), time: t, wave: calm ? 0 : 1, form: this.scene.look === "sheet" || !body.shape ? 0 : 1,
        alpha: entrance * ("plane" in body.rest ? 0.93 : 1), mood, gaze: body.gaze, warm: this.warmth(), found: this.lit, seams: this.scene.seams, blink: calm || wink > 0.04 ? 0 : Math.sin((wink / 0.04) * Math.PI),
      });
    });
    this.drawLights(ctx, view, size);
  }

  /** A sheet fills with light, country by country. */
  private warmth() {
    const all = this.scene.homes.length;
    return this.scene.look === "sheet" || !this.scene.shapes.length ? (all > 1 ? (this.lit.size / all) * 0.94 : 0) : 0;
  }

  private drawFlight(ctx: CanvasRenderingContext2D, { view, size, calm, dt }: Moment, leaving: Leaving) {
    const past = this.time - leaving.at, t = Math.min(1, past / FLIGHT), e = smooth(t), gone = clamp(0, (past - FLIGHT) / SINKING, 1);
    if (t >= 1 && !leaving.arrived) {
      leaving.arrived = true;
      if (!calm) this.sparkle(leaving.good);
      this.onArrive?.();
    }
    this.bodies.forEach((body, i) => {
      const { shape } = body, [hx, hy] = toScreen(view, size, body.home), bed = shape && this.bedOf(shape);
      const px = shape ? Math.max(6, Math.min(shape.km * view.k, (leaving.room.w * 0.92) / shape.width, (leaving.room.h * 0.92) / shape.height)) : ON_ISLANDS;
      const [mx, my] = [leaving.room.x + leaving.room.w / 2, leaving.room.y + leaving.room.h / 2], whole = shape && px < shape.km * view.k * 0.98;
      const goal: Spot = !shape ? [hx, hy - ON_ISLANDS * 0.62] : whole ? [mx, my] : [hx, hy];
      const x = lerp(body.from.at[0], goal[0], e), y = lerp(body.from.at[1], goal[1], e) - Math.sin(Math.PI * e) * 26, size0 = body.from.px;
      const warm = Math.max(this.warmth() * (shape ? 1 - e * 0.5 : 1), leaving.good ? smooth((t - 0.35) / 0.65) : 0), time = this.time + i;
      body.gaze = [lerp(body.gaze[0], 0, step(6, dt)), lerp(body.gaze[1], 0.5, step(6, dt))];
      // Islands are too small to hold it: it stays above them. Any other country takes it in.
      const alpha = shape ? (1 - smooth(gone)) * (leaving.good ? 0.97 : 0.85) : 0.97;
      drawGhost(ctx, shape, {
        x, y: shape ? y : y + (calm ? 0 : Math.sin(time * 1.4) * 2 * gone), px: size0 * (px / size0) ** e, time, wave: calm ? 0 : shape ? 1 - e * 0.8 : 0.8, form: shape ? (this.scene.look === "sheet" ? e : 1) : 0,
        alpha, mood: t < 1 || gone < 0.6 ? (leaving.good ? "glad" : "longing") : leaving.good ? "glad" : "asleep", gaze: body.gaze, warm, lean: clamp(-1, (goal[0] - body.from.at[0]) / 160, 1) * Math.sin(Math.PI * e), found: this.lit, bed: bed ? { face: bed, share: e } : undefined,
      });
      if (shape && gone > 0) for (const face of this.facesOf(body, view, size)) {
        ctx.save();
        ctx.globalAlpha = smooth(gone * 1.6);
        drawFace(ctx, face.at, face.r, { mood: leaving.good && past < FLIGHT + 1.5 ? "glad" : "asleep", gaze: [0, calm ? 0 : Math.sin(time * 1.6) * 0.16], time, wave: 0 });
        ctx.restore();
      }
    });
    if (!calm && past > FLIGHT + 2) this.drawSnores(ctx, view, size, past - FLIGHT - 2);
  }

  private drawSnores(ctx: CanvasRenderingContext2D, view: View, size: Size, past: number) {
    const [face] = this.faces(view, size);
    if (!face) return;
    ctx.save();
    ctx.strokeStyle = "#fff6d8"; ctx.lineCap = ctx.lineJoin = "round";
    for (let i = 0; i < 2; i++) {
      const t = ((past + i * 1.1) % 2.2) / 2.2, s = 3 + t * 3.4, x = face.at[0] + face.r * 1.15 + t * 9 + Math.sin(t * 5) * 2, y = face.at[1] - face.r * 0.5 - t * 24;
      ctx.globalAlpha = Math.sin(Math.PI * t) * 0.85; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.lineTo(x + s, y + s); ctx.stroke();
    }
    ctx.restore();
  }

  private sparkle(good: boolean) {
    for (const body of this.bodies) {
      const km = body.shape?.km ?? 0;
      for (let i = 0; i < (good ? 26 : 7); i++) {
        const angle = i * 2.4, far = Math.sqrt((i + 0.5) / 26) * km * 0.42;
        this.motes.push({ from: [body.home[0] + Math.cos(angle) * far, body.home[1] + Math.sin(angle) * far * 0.8], at: [0, 0], way: [Math.cos(angle * 1.7) * 13, -26 - (i % 7) * 7], age: -(i % 5) * 0.05, life: 1 + (i % 6) * 0.14, size: 1.3 + (i % 3) * 0.7 });
      }
    }
  }

  /** `ceiling` is the upper edge of the map: no spark flies into the words above it. */
  private drawMotes(ctx: CanvasRenderingContext2D, { dt, view, size }: Moment, ceiling: number) {
    if (!this.motes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    this.motes = this.motes.filter((mote) => {
      mote.age += dt;
      if (mote.age < 0) return true;
      if (mote.age > mote.life) return false;
      mote.at = [mote.at[0] + mote.way[0] * dt, mote.at[1] + mote.way[1] * dt];
      const [x, y] = toScreen(view, size, mote.from), t = mote.age / mote.life;
      if (y + mote.at[1] < ceiling) return true;
      ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.9;
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath(); ctx.arc(x + mote.at[0], y + mote.at[1], mote.size * (1.2 - t * 0.5), 0, Math.PI * 2); ctx.fill();
      return true;
    });
    ctx.restore();
  }

  private carryLights(dt: number) {
    this.lights = this.lights.filter((light) => {
      light.age += dt / 0.5;
      if (light.age < 1) return true;
      this.lit = new Set([...this.lit, light.code]);
      this.gladUntil = this.time + 1.3;
      return false;
    });
  }

  private drawLights(ctx: CanvasRenderingContext2D, view: View, size: Size) {
    const [body] = this.bodies;
    if (!body || !this.lights.length) return;
    const [bx, by] = this.waiting(body, view, size);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const light of this.lights) {
      const [fx, fy] = toScreen(view, size, light.from);
      for (let i = 0; i < 6; i++) {
        const e = smooth(light.age - i * 0.035);
        ctx.globalAlpha = 0.95 - i * 0.15; ctx.fillStyle = i ? "#ffb655" : "#fff0c0";
        ctx.beginPath(); ctx.arc(lerp(fx, bx, e), lerp(fy, by, e) - Math.sin(Math.PI * e) * 30, 6.5 - i * 0.9, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }
}
