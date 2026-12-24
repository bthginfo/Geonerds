import { Envelope, drawBalloon, type Cloth } from "./balloon-art";
import { BALLOON, cloudY, type Course, type Gate } from "./course";
import { DAY_SECONDS, LAND, ROCK, SNOW, WATER, clamp, css, hex, lightAt, mix, smooth, times, type Light, type Rgb } from "./light";
import { BAD, GOLD, GOOD, INK, PAPER, drawHoop, drawPostcard, drawStar, drawStorm } from "./props";
import { PRE, RIDGE_RATES, glowAt, groundAt, type Route } from "./route-data";
import { buildScenery, sample, spritesOf, type Scenery } from "./scenery";
import type { BalloonSim, SimEvent } from "./sim";
import { CLOUD_ART, SpriteSheet } from "./sprites";

export interface Texts {
  /** Name of a country in the language of the player. */
  name: (cca3: string) => string;
  cloth: (cca3: string) => Cloth | undefined;
}
/** Another cut of the same world, for pictures: pixels per height unit and per second, sea level and place of the balloon. */
export interface Frame { unit: number; pps: number; base: number; x: number }
interface Bit { x: number; y: number; vx: number; vy: number; spin: number; angle: number; size: number; life: number; age: number; colour: string; kind: "paper" | "puff" | "drop" | "spark" }
interface Passed { picked: number; ok: boolean; age: number }
interface Pill { lines: string[]; w: number; h: number; size: number }

/** How far away each row of distant mountains seems: speed, height, base above the sea, air in between. */
const RIDGES = [{ pace: 0.6, size: 0.93, base: 1.6, air: 0.42 }, { pace: 0.36, size: 0.86, base: 3.6, air: 0.64 }, { pace: 0.2, size: 0.8, base: 5.8, air: 0.8 }] as const;
const HORIZON = 7.4;
/** Speed of the paper sheets; what stands in front passes a little faster. */
const NEAR = [1, 1, 1.13, 1.32] as const;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** Breaks a long name into two lines of about the same length. */
function splitName(name: string, most: number, measure: (line: string) => number) {
  const words = name.split(/(?<=[ -])/);
  if (words.length < 2 || measure(name) <= most) return [name];
  let best = Infinity, lines = [name];
  for (let i = 1; i < words.length; i++) { const pair = [words.slice(0, i).join("").trim(), words.slice(i).join("").trim()], wide = Math.max(...pair.map(measure)); if (wide < best) { best = wide; lines = pair; } }
  return lines;
}

export class BalloonPainter {
  private readonly ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1; private fullDpr = 1;
  private top = 0;
  /** Pixels per height unit and per route second, sea level and place of the balloon on the screen. */
  unit = 5; pps = 120; private base = 0; private bx = 0;
  private sprites: SpriteSheet | null = null;
  private clouds: SpriteSheet | null = null;
  private spriteKey = "";
  private scenery: Scenery | null = null;
  private route: Route | null = null;
  private course: Course | null = null;
  private dayStart = 0.1;
  private readonly envelope = new Envelope();
  private worn = ""; private roll: { from: string; to: string; age: number } | null = null;
  private bits: Bit[] = [];
  private passed = new Map<number, Passed>();
  private title: { text: string; age: number; lines?: string[] } | null = null;
  private readonly pills = new Map<string, Pill>();
  private family = "sans-serif"; private display = "sans-serif";
  private swing = 0; private swingSpeed = 0; private squash = 0; private lastVy = 0;
  private shake = 0; private flash = 0; private fall = 0;
  private pops: { x: number; y: number; text: string; age: number }[] = [];
  private now = 0;
  /** Drops to simpler drawing where the device cannot keep up. */
  private detail = 2;
  private watch = { sum: 0, n: 0, before: 0, settled: false };
  private frame: HTMLCanvasElement | null = null;
  private moods: Rgb[] = [];
  private rocket = 0; private party = false;
  /** Country whose flag the balloon wears. */
  wanted = "";

  constructor(private readonly canvas: HTMLCanvasElement, private readonly texts: Texts, private readonly reduced: boolean) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
  }

  /** `top` and `bottom` are the parts of the screen covered by the bars. */
  resize({ width, height, top, bottom, dpr, frame }: { width: number; height: number; top: number; bottom: number; dpr: number; frame?: Frame }) {
    this.fullDpr = this.dpr = Math.min(2, Math.max(1, dpr));
    this.w = width; this.h = height; this.top = top;
    this.fit();
    const style = getComputedStyle(this.canvas), signs = style.getPropertyValue("--font-signs").trim();
    this.family = style.fontFamily || "sans-serif";
    this.display = signs ? `${signs}, ${this.family}` : this.family;
    this.pills.clear();
    const floor = Math.max(bottom + 14, Math.min(120, height * 0.135));
    this.base = height - floor;
    this.unit = Math.max(2.2, (this.base - top - 2) / 100);
    this.pps = clamp(width * 0.3, 112, 250);
    this.bx = Math.round(width * (width < 640 ? 0.27 : 0.28));
    if (frame) { this.base = frame.base; this.unit = frame.unit; this.pps = frame.pps; this.bx = frame.x; }
    this.frame = null;
    this.prepare();
  }

  private fit() {
    const w = Math.round(this.w * this.dpr), h = Math.round(this.h * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  /** A new flight: `day` is the time of day at its start. */
  setCourse(course: Course, day: number) {
    this.course = course; this.route = course.route; this.dayStart = day;
    this.scenery = buildScenery(course.route);
    this.passed.clear(); this.bits = []; this.pops = []; this.title = null; this.roll = null; this.party = false; this.worn = "";
    this.wanted = course.route.legs[Math.max(0, course.gates.findIndex((gate) => gate.t > course.begin))].c;
    this.moods = this.regionColours(course.route);
    this.prepare();
  }

  private prepare() {
    if (this.envelope.resize(this.unit * this.dpr)) this.worn = "";
    if (!this.scenery || !this.route || !this.w) return;
    const scale = Math.round(this.unit * this.dpr * 10) / 10, key = `${this.route.id}:${scale}`;
    if (key === this.spriteKey) return;
    this.sprites = new SpriteSheet(scale, spritesOf(this.scenery)); this.clouds = new SpriteSheet(scale * 1.4, Object.keys(CLOUD_ART)); this.spriteKey = key;
  }

  // ---------- what happens

  handle(event: SimEvent, sim: BalloonSim) {
    const x = this.bx, u = this.unit, y = this.base - (sim.y + BALLOON.centre) * u;
    if (event.type === "gate") {
      const { gate, picked, ok } = event, next = this.texts.cloth(gate.to), ringY = this.base - gate.rings[picked].y * u;
      this.passed.set(gate.index, { picked, ok, age: 0 });
      this.roll = { from: gate.from, to: gate.to, age: this.reduced ? 0.9 : 0 }; this.wanted = gate.to;
      this.title = { text: this.texts.name(gate.to), age: 0 };
      this.burst(x, ringY, ok ? 52 : 22, ok ? [...(next?.colours ?? []), "#ffffff", GOLD] : ["#d8d2c6", "#b9b2a8", BAD], gate.r * u);
      if (ok) this.squash = 1; else this.shake = 1;
      if (event.points) this.pops.push({ x, y: ringY - gate.r * u * 0.5, text: `+${Math.round(event.points)}`, age: 0 });
    } else if (event.type === "star") {
      for (let i = 0; i < 7; i++) this.bits.push(this.bit("spark", x + 6, this.base - event.y * u, GOLD, 60));
    } else if (event.type === "card") {
      this.burst(x + 8, this.base - event.card.y * u, 12, [PAPER, GOLD, "#8ecbd8"], 10);
    } else if (event.type === "hit") {
      this.shake = 1; this.flash = event.cause === "cloud" ? 1 : 0.5; this.squash = -1;
      if (event.cause === "cloud") for (let i = 0; i < 14; i++) this.bits.push(this.bit("spark", x, y, "#ffe27a", 150));
      else this.dust(x, this.base - sim.y * u, event.cause === "water", 18);
    } else if (event.type === "bounce") this.dust(x, this.base - sim.y * u, event.water, 8);
    else if (event.type === "arrive" && !event.early) { this.party = true; this.rocket = 0; this.burst(x, y - 40, 60, [...(this.texts.cloth(this.wanted)?.colours ?? []), "#fff", GOLD], 30); }
  }

  private bit(kind: Bit["kind"], x: number, y: number, colour: string, speed: number): Bit {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.9);
    return { kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, spin: (Math.random() - 0.5) * 12, angle: Math.random() * 6, size: kind === "paper" ? 3 + Math.random() * 4.5 : 1.6 + Math.random() * 2.4, life: 0.7 + Math.random() * (kind === "paper" ? 1.5 : 0.5), age: 0, colour };
  }
  private burst(x: number, y: number, count: number, colours: readonly string[], spread: number) {
    const n = this.reduced ? Math.min(10, count) : count;
    for (let i = 0; i < n; i++) { const b = this.bit("paper", x + (Math.random() - 0.5) * spread * 0.5, y + (Math.random() - 0.5) * spread * 1.7, colours[i % colours.length], 170); b.vx += 60; this.bits.push(b); }
  }
  private dust(x: number, y: number, water: boolean, count: number) {
    for (let i = 0; i < count; i++) { const b = this.bit(water ? "drop" : "puff", x + (Math.random() - 0.5) * 16, y, water ? "#dff4fb" : "#efe2c8", water ? 130 : 70); b.vy = -Math.abs(b.vy) * (water ? 1.3 : 0.5); b.size *= water ? 1 : 2.4; b.life *= 0.8; this.bits.push(b); }
  }

  // ---------- the picture

  private X(t: number, s: number, sheet = 0) { return this.bx + (t - s) * this.pps * NEAR[sheet]; }
  private Y(units: number) { return this.base - units * this.unit; }
  /** Route times at the left and right edge of the screen, with some room for what reaches over it. */
  private span(s: number, sheet = 0, room = 14): [number, number] { const speed = this.pps * NEAR[sheet]; return [s - (this.bx + room) / speed, s + (this.w - this.bx + room) / speed]; }

  /** `dt` 0 keeps the picture still while paused. */
  draw(sim: BalloonSim, dt: number) {
    const { ctx, course, route, scenery, sprites, clouds } = this;
    if (!course || !route || !scenery || !sprites || !clouds || !this.w) return;
    const { t: s, y } = sim.view, day = this.dayStart + s / DAY_SECONDS, light = lightAt(day);
    this.now += dt;
    this.move(sim, dt);
    sprites.light(light.tint); clouds.light(mix(light.tint, [1, 1, 1], 0.25));
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sky(light, day, s);
    if (this.shake > 0.02 && !this.reduced) ctx.translate(Math.sin(this.now * 71) * this.shake * 4, Math.cos(this.now * 57) * this.shake * 3);
    this.distance(light, s);
    this.bigName(light);
    this.land(light, s);
    this.welcome(light, s);
    for (const gate of course.gates) this.gateBack(gate, sim, s, light);
    this.extras(sim, s, light);
    for (const gate of course.gates) this.labels(gate, sim, s);
    this.streaks(s, light);
    this.dressUp();
    const blink = sim.safe > 0 && (sim.phase === "fly" || sim.phase === "sink") ? 0.62 + 0.38 * Math.cos(this.now * 17) : 1;
    ctx.globalAlpha = blink;
    drawBalloon(ctx, this.envelope, { x: this.bx, y: this.Y(y), scale: this.unit, swing: this.swing, heat: sim.heat, burning: sim.burning, night: light.night, now: this.now, tint: light.tint, squash: this.squash });
    ctx.globalAlpha = 1;
    for (const gate of course.gates) this.gateFront(gate, sim, s);
    this.particles();
    if (this.flash > 0.02) { ctx.globalAlpha = this.flash * 0.45; ctx.fillStyle = "#fff6d8"; ctx.fillRect(-9, -9, this.w + 18, this.h + 18); ctx.globalAlpha = 1; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage((this.frame ??= this.edges()), 0, 0, this.canvas.width, this.canvas.height);
    this.adapt(dt);
  }

  /** The landscape alone at route second `s`, with whatever `paint` adds under the paper grain. */
  still(s: number, day: number, paint: (ctx: CanvasRenderingContext2D, light: Light) => void) {
    const { ctx } = this, light = lightAt(day);
    this.sprites!.light(light.tint); this.clouds!.light(mix(light.tint, [1, 1, 1], 0.25));
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sky(light, day, s); this.distance(light, s); this.land(light, s);
    paint(ctx, light);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.edges(), 0, 0, this.canvas.width, this.canvas.height);
  }

  /** Fewer details when frames come late; back again if that does not help. */
  private adapt(dt: number) {
    const w = this.watch;
    if (w.settled || dt <= 0) return;
    w.sum += dt;
    if (++w.n < 150) return;
    const mean = w.sum / w.n; w.sum = w.n = 0;
    if (w.before && mean > w.before * 0.88) { this.detail++; w.settled = true; }
    else if (mean > 1 / 47 && this.detail > 0) { w.before = mean; this.detail--; }
    else w.before = 0;
    const dpr = this.detail > 0 ? this.fullDpr : Math.min(this.fullDpr, 1.25);
    if (dpr !== this.dpr) { this.dpr = dpr; this.fit(); this.prepare(); }
  }

  private move(sim: BalloonSim, dt: number) {
    if (dt <= 0) return;
    const push = clamp((sim.vy - this.lastVy) / dt / 260, -1, 1), sway = this.reduced ? 0 : Math.sin(this.now * 1.25) * 0.028;
    this.lastVy = sim.vy;
    // A pendulum that follows every change of speed.
    const wish = sway - clamp(sim.vy / 30, -1, 1) * 0.05 + push * 0.12;
    this.swingSpeed += ((this.reduced ? 0 : wish) - this.swing) * 26 * dt - this.swingSpeed * 3.4 * dt;
    this.swing = clamp(this.swing + this.swingSpeed * dt, -0.34, 0.34);
    this.squash *= Math.max(0, 1 - dt * 4.5); this.shake *= Math.max(0, 1 - dt * 5); this.flash *= Math.max(0, 1 - dt * 5);
    for (const p of this.passed.values()) p.age += dt;
    this.fall = sim.phase === "fly" || sim.phase === "ready" ? 0 : this.fall + dt;
    if (this.title) { this.title.age += dt; if (this.title.age > 3.7) this.title = null; }
    if (this.roll) this.roll.age += dt;
    for (const p of this.pops) p.age += dt;
    this.pops = this.pops.filter((p) => p.age < 1.1);
    const wind = this.pps * sim.pace * 0.85;
    for (const b of this.bits) {
      b.age += dt; b.angle += b.spin * dt;
      b.vx += (-wind - b.vx) * (b.kind === "paper" ? 1.05 : 0.66) * dt;
      b.vy += (b.kind === "paper" ? 150 : b.kind === "drop" ? 420 : b.kind === "puff" ? -18 : 120) * dt;
      if (b.kind === "paper") b.vy = Math.min(b.vy, 85 + 20 * Math.sin(b.angle));
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    if (!this.party || this.reduced) return;
    this.rocket -= dt;
    if (this.rocket > 0) return;
    this.rocket = 0.42;
    const x = this.w * (0.2 + Math.random() * 0.7), y = this.top + (this.base - this.top) * (0.12 + Math.random() * 0.35), colour = [GOLD, "#ff8f6b", "#6fd3b4", "#f28bb8"][Math.floor(Math.random() * 4)];
    for (let i = 0; i < 30; i++) { const b = this.bit("spark", x, y, colour, 170); b.vy += 40; b.size *= 1.25; b.life += 0.6; this.bits.push(b); }
    const flag = this.texts.cloth(this.wanted)?.colours ?? [];
    for (let i = 0; i < 9; i++) { const b = this.bit("paper", this.w * (0.1 + Math.random() * 1.1), this.top - 8 - Math.random() * 90, [...flag, "#ffffff", GOLD][i % (flag.length + 2)], 40); b.vy = 30; b.life = 3.4; this.bits.push(b); }
  }

  private sunAt = { x: 0, up: 0 };
  private sky(light: Light, day: number, s: number) {
    const { ctx, w } = this, horizon = this.Y(4), sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, css(light.top)); sky.addColorStop(0.55, css(light.mid)); sky.addColorStop(1, css(light.low));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, this.h);
    const p = ((day % 1) + 1) % 1, tall = horizon - this.top;
    if (light.night > 0.08) {
      ctx.fillStyle = "#fffbe8";
      for (let i = 0; i < 90; i++) {
        const fy = hash(i + 400), span = w * 1.2, x = (((hash(i) * span - s * 1.6) % span) + span) % span;
        ctx.globalAlpha = light.night * (0.35 + 0.065 * ((i * 7) % 10)) * (this.reduced ? 1 : 0.75 + 0.25 * Math.sin(this.now * 2 + i));
        ctx.beginPath(); ctx.arc(x, fy * fy * tall * 0.92 + 4, 0.55 + ((i * 13) % 7) / 9, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // The sun, later the moon: a disc in rings of paper.
    const r = Math.min(34, 15 + w * 0.014) * (this.h < 480 ? 0.7 : 1), sun = p > 0.95 ? (p - 1) / 0.57 : p / 0.57, moon = (p - 0.6) / 0.36;
    const disc = (f: number, colours: readonly string[], size: number) => {
      const x = w * (0.16 + 0.74 * f), y = horizon - Math.sin(Math.PI * clamp(f, -0.1, 1.1)) * tall * 0.8 + size * 0.4;
      colours.forEach((colour, i) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, size * [3.6, 2.5, 1.65, 1][i], 0, 7); ctx.fill(); });
      return [x, y] as const;
    };
    this.sunAt.up = 0;
    if (sun > -0.09 && sun < 1.09) {
      const low = clamp(1 - Math.sin(Math.PI * clamp(sun)) * 1.4), [x] = disc(sun, ["rgba(255,244,214,.12)", "rgba(255,240,200,.17)", "rgba(255,236,184,.3)", css(mix(hex("#fff8e2"), hex("#ffbf73"), low))], r);
      this.sunAt = { x, up: 0.35 + low * 0.65 };
    }
    if (moon > -0.09 && moon < 1.09) {
      const [x, y] = disc(moon, ["rgba(206,220,255,.05)", "rgba(206,220,255,.08)", "rgba(214,226,255,.14)", "#f3f1e4"], r * 0.86);
      ctx.fillStyle = "rgba(164,170,190,.35)";
      for (const [a, b, c] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.26], [0.2, -0.42, 0.13]]) { ctx.beginPath(); ctx.arc(x + a * r, y + b * r, c * r, 0, 7); ctx.fill(); }
      this.sunAt = { x, up: 0.5 };
    }
    // Clouds in two depths.
    for (let row = 0; row < 2; row++) {
      const speed = [7, 17][row] * (this.reduced ? 0.4 : 1), size = ([0.62, 1.05][row] * clamp(5.6 / this.unit, 0.85, 1.5)) / 1.4 / this.dpr, gap = [230, 370][row] * Math.max(1, w / 900), n = Math.ceil((w + 440) / gap), round = n * gap;
      for (let i = 0; i < n; i++) {
        const lane = i * gap - s * speed - this.now * [1.2, 2.4][row] * (this.reduced ? 0 : 1), x = (((lane % round) + round) % round) - 220, k = i * 5 + row * 3;
        ctx.globalAlpha = [0.5, 0.86][row] * (1 - light.night * 0.5);
        this.clouds!.put(ctx, ["puff1", "wisp", "puff2"][k % 3], x, this.top + tall * ([0.13, 0.22][row] + 0.42 * (((k * 37) % 10) / 10)), size, 0, k % 2 > 0);
      }
    }
    ctx.globalAlpha = 1;
    if (light.night < 0.6 && this.detail > 0) this.birds(s, light);
  }

  private birds(s: number, light: Light) {
    const { ctx, w } = this;
    ctx.strokeStyle = css(mix(hex("#3b4263"), light.mid, 0.25), 0.75 * (1 - light.night)); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = Math.max(1.2, this.unit * 0.26);
    ctx.beginPath();
    for (let flock = 0; flock < 2; flock++) {
      const lane = flock * 9 + 6 - s * 0.62 + this.now * 0.12, x0 = ((((lane % 15) + 15) % 15) / 15) * (w * 2.4) - w * 0.5, y0 = this.top + (this.base - this.top) * (0.17 + flock * 0.16);
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2), u = this.unit, x = x0 - row * u * 2.6, y = y0 + (side * row + row * 0.4) * u, flap = Math.sin(this.now * 8 + i * 1.3) * u * 0.64, r = u * 0.95;
        ctx.moveTo(x - r, y - flap * 0.6 - u * 0.2); ctx.quadraticCurveTo(x - r * 0.4, y - u * 0.4, x, y); ctx.quadraticCurveTo(x + r * 0.4, y - u * 0.4, x + r, y - flap * 0.6 - u * 0.2);
      }
    }
    ctx.stroke();
  }

  /** Real mountains further away, each row paler, slower and with snow of its own. */
  private distance(light: Light, s: number) {
    const { ctx, w, route, scenery } = this;
    if (!route || !scenery) return;
    const sea = this.Y(HORIZON), water = ctx.createLinearGradient(0, sea, 0, this.base);
    water.addColorStop(0, css(mix(times(WATER[0], light.tint), light.haze, 0.66))); water.addColorStop(1, css(mix(times(WATER[1], light.tint), light.haze, 0.3)));
    ctx.fillStyle = water; ctx.fillRect(-9, sea, w + 18, this.h - sea);
    this.glitter(sea, this.base, light, s);
    const x = clamp((s + 1 + PRE) * 2, 0, this.moods.length - 1.001), i = Math.floor(x), here = mix(this.moods[i], this.moods[i + 1], x - i), snowAt = sample(scenery.snow, 2, s);
    for (let k = 2; k >= 0; k--) this.ridge(k as 0 | 1 | 2, times(here, light.tint), snowAt, light, s);
  }

  /** Light of the low sun on the water. */
  private glitter(from: number, to: number, light: Light, s: number) {
    const { x, up } = this.sunAt, { ctx } = this;
    if (up < 0.4) return;
    ctx.fillStyle = light.night > 0.5 ? "rgba(226,234,255,.4)" : "rgba(255,236,190,.62)"; ctx.globalAlpha = up;
    for (let y = from + 3, i = 0; y < to; y += 4.4, i++) { const wide = 7 + i * 5.5 + Math.sin(this.now * 1.7 + i * 2.1) * 5; ctx.fillRect(x - wide / 2 + Math.sin(i * 7.3 + s) * 7, y, wide, 1.5); }
    ctx.globalAlpha = 1;
  }

  private ridge(k: 0 | 1 | 2, here: Rgb, snowAt: number, light: Light, s: number) {
    const { ctx, w, route } = this, { pace, size, base, air } = RIDGES[k], values = route!.ridges[k], rate = RIDGE_RATES[k], speed = this.pps * pace, step = speed / rate;
    const first = Math.floor((s - (this.bx + 12) / speed + PRE) * rate), last = Math.ceil((s + (w - this.bx + 12) / speed + PRE) * rate), px = (i: number) => this.bx + (i / rate - PRE - s) * speed, height = (i: number) => values[clamp(i, 0, values.length - 1)] * size + base;
    // Between two samples a small step keeps the edge rough, like torn paper.
    const between = (i: number) => { const a = height(i), b = height(i + 1), h = hash(i + k * 97) - 0.5; return [px(i) + step * (0.5 + h * 0.3), (a + b) / 2 + h * Math.min(1.6, Math.abs(b - a) * 0.3 + 0.3)] as const; };
    let highest = 0;
    ctx.beginPath(); ctx.moveTo(px(first), this.h);
    for (let i = first; i <= last; i++) { const v = height(i), dry = v > base + 0.6; highest = Math.max(highest, v); ctx.lineTo(px(i), dry ? this.Y(v) : this.Y(-2)); if (dry && height(i + 1) > base + 0.6) { const [mx, mv] = between(i); ctx.lineTo(mx, this.Y(mv)); } }
    ctx.lineTo(px(last + 1), this.h); ctx.closePath();
    const colour = mix(here, light.haze, air), fill = ctx.createLinearGradient(0, this.Y(highest), 0, this.base);
    fill.addColorStop(0, css(mix(colour, times(ROCK, light.tint), 0.2 * (1 - k * 0.25)))); fill.addColorStop(1, css(mix(colour, light.haze, 0.6)));
    if (this.detail > 1) { ctx.save(); ctx.translate(0, -1.6); ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fill(); ctx.restore(); }
    ctx.fillStyle = fill; ctx.fill();
    // Snow on the summits, with tongues that reach down.
    const line = snowAt * size + base;
    if (highest <= line) return;
    ctx.fillStyle = css(mix(times(SNOW, light.tint), light.haze, air * 0.7)); ctx.beginPath();
    for (let i = first; i <= last; i++) {
      if (height(i) <= line) continue;
      let j = i; while (j < last && height(j + 1) > line) j++;
      ctx.moveTo(px(i) - step * 0.4, this.Y(line));
      for (let n = i; n <= j; n++) { ctx.lineTo(px(n), this.Y(height(n))); if (n < j) { const [mx, mv] = between(n); ctx.lineTo(mx, this.Y(mv)); } }
      ctx.lineTo(px(j) + step * 0.4, this.Y(line));
      for (let n = j; n >= i; n--) { const over = height(n) - line, drop = n % 2 ? 0.25 : 0.8; ctx.lineTo(px(n) + step * 0.2, this.Y(line + over * (1 - drop) * 0.75)); }
      ctx.closePath(); i = j;
    }
    ctx.fill();
  }

  /** Average colour of the land around every half second; distant rows use it so that a region has one mood. */
  private regionColours(route: Route) {
    const colours: Rgb[] = [];
    for (let i = 0; i < route.path.length; i++) {
      let sum: Rgb = [0, 0, 0], n = 0;
      for (let d = -30; d <= 30; d += 5) { const kind = route.biomes[clamp(i * 6 + d, 0, route.biomes.length - 1)]; if (kind === "s") continue; const c = LAND[kind]?.[1] ?? LAND.f[1]; sum = [sum[0] + c[0], sum[1] + c[1], sum[2] + c[2]]; n++; }
      colours.push(n ? [sum[0] / n, sum[1] / n, sum[2] / n] : colours[i - 1] ?? LAND.f[1]);
    }
    return colours;
  }

  /** Name of the country that begins here, in large paper letters on the sky. */
  private bigName(light: Light) {
    const { title, ctx, w } = this;
    if (!title) return;
    const show = smooth(title.age / 0.35) * smooth((3.7 - title.age) / 1);
    if (show <= 0) return;
    const tall = this.base - this.top, size = Math.min(tall * 0.17, w * 0.17, 104);
    ctx.font = `700 ${size}px ${this.display}`;
    title.lines ??= splitName(title.text, w * 0.8, (line) => ctx.measureText(line).width);
    const width = Math.max(...title.lines.map((line) => ctx.measureText(line).width)), fit = Math.min(1, (w * 0.82) / width);
    ctx.save(); ctx.translate(w * 0.52 + (this.reduced ? 0 : (1.7 - title.age) * this.pps * 0.1), this.top + tall * 0.2); ctx.scale(fit, fit); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    title.lines.forEach((line, i) => {
      const y = (i - (title.lines!.length - 1) / 2) * size * 0.98;
      ctx.globalAlpha = show * 0.2; ctx.fillStyle = "#1b2148"; ctx.fillText(line, size * 0.035, y + size * 0.055);
      ctx.globalAlpha = show * (0.92 - light.night * 0.12); ctx.fillStyle = "#fffaf0"; ctx.fillText(line, 0, y);
    });
    ctx.restore(); ctx.globalAlpha = 1;
  }

  /** Colour of one kind of land on one sheet. */
  private tone(kind: string, sheet: 0 | 1 | 2 | 3, light: Light) { return css(mix(times((LAND[kind] ?? LAND.f)[sheet], light.tint), light.haze, [0.08, 0.04, 0.02, 0][sheet])); }

  /** One paper sheet. Where the land changes, the next kind lies over the last one with a slanted edge. */
  private sheet(sheet: 0 | 1 | 2 | 3, light: Light, s: number, a: number, b: number, first: number, last: number, step: number) {
    const { ctx } = this, { rate, sheets, zones } = this.scenery!, values = sheets[sheet], deep = this.h + 40;
    const line = (from: number) => { for (let i = from; i < last; i += step) ctx.lineTo(this.X(i / rate - PRE, s, sheet), this.Y(values[i])); ctx.lineTo(this.X(last / rate - PRE, s, sheet) + 2, this.Y(values[last])); ctx.lineTo(this.X(last / rate - PRE, s, sheet) + 2, deep); };
    const list = zones[sheet ? 1 : 0];
    let k = 0;
    while (k + 1 < list.length && list[k + 1].from <= a - 0.6) k++;
    ctx.beginPath(); ctx.moveTo(this.X(first / rate - PRE, s, sheet) - 2, deep); line(first); ctx.closePath(); ctx.fillStyle = this.tone(list[k].kind, sheet, light); ctx.fill();
    for (k++; k < list.length && list[k].from < b + 0.6; k++) {
      const zone = list[k], start = clamp(Math.ceil((zone.from + PRE) * rate), 0, values.length - 1), x = this.X(zone.from, s, sheet), y = this.Y(sample(values, rate, zone.from)), lean = (hash(zone.from + sheet * 17) - 0.5) * 2, run = (lean < 0 ? -0.55 : 0.55) + lean * 0.5, tall = deep - y, foot = x + run * tall;
      const seam = (shift: number) => { ctx.beginPath(); ctx.moveTo(x + shift, y); line(Math.max(first, start)); ctx.lineTo(foot + shift, deep); ctx.bezierCurveTo(foot + shift - run * tall * 0.2, deep - tall * 0.35, x + shift + run * tall * 0.05, y + tall * 0.45, x + shift, y); ctx.closePath(); };
      if (this.detail > 0) { ctx.fillStyle = "rgba(26,22,54,.1)"; seam(-5); ctx.fill(); seam(-2); ctx.fill(); }
      seam(0); ctx.fillStyle = this.tone(zone.kind, sheet, light); ctx.fill();
    }
  }

  private land(light: Light, s: number) {
    const { ctx, scenery } = this, { rate, sheets, snow, jag } = scenery!, base = sheets[0], end = base.length - 1;
    const range = (sheet: 0 | 1 | 2 | 3) => { const [a, b] = this.span(s, sheet); return [a, b, clamp(Math.floor((a + PRE) * rate), 0, end), clamp(Math.ceil((b + PRE) * rate), 0, end)] as const; };
    const outline = (sheet: 0 | 1 | 2 | 3, first: number, last: number, step: number, up: number) => {
      const values = sheets[sheet], px = (i: number) => this.X(i / rate - PRE, s, sheet);
      ctx.beginPath(); ctx.moveTo(px(first) - 2, this.h + 40);
      for (let i = first; i <= last; i += step) ctx.lineTo(px(i), this.Y(values[i]) - up);
      ctx.lineTo(px(last) + 2, this.Y(values[last]) - up); ctx.lineTo(px(last) + 2, this.h + 40); ctx.closePath();
    };

    // ---- back sheet: the true profile
    const [a, b, first, last] = range(0), px = (i: number) => this.X(i / rate - PRE, s);
    outline(0, first, last, 1, 3); ctx.fillStyle = `rgba(30,26,60,${0.05 + light.night * 0.05})`; ctx.fill();
    this.sheet(0, light, s, a, b, first, last, 1);
    outline(0, first, last, 1, 0);
    const snowHere = sample(snow, 2, s + 0.6), rock = ctx.createLinearGradient(0, this.Y(snowHere * 0.42), 0, this.Y(snowHere * 0.96)), stone = times(ROCK, light.tint);
    rock.addColorStop(0, css(stone, 0)); rock.addColorStop(1, css(stone, 0.88)); ctx.fillStyle = rock; ctx.fill();
    // Snow fields whose tongues run down the slopes.
    ctx.fillStyle = css(mix(times(SNOW, light.tint), light.haze, 0.05)); ctx.beginPath();
    for (let i = first; i <= last; i++) {
      const line = sample(snow, 2, i / rate - PRE);
      if (base[i] <= line) continue;
      let j = i; while (j < last && base[j + 1] > line) j++;
      ctx.moveTo(px(i) - 1, this.Y(line));
      for (let k = i; k <= j; k++) ctx.lineTo(px(k), this.Y(base[k]));
      ctx.lineTo(px(j) + 1, this.Y(line));
      // Every other point is a tongue; the ones between leave rock bare up to well below the crest.
      for (let k = j - 1, n = Math.floor(j / 3); k > i; k -= 2 + Math.round(jag[Math.max(0, k)] * 2), n--) { const over = base[k] - line; ctx.lineTo(px(k), this.Y(n % 2 ? line - jag[k] * 1.8 : line + Math.min(over * 0.62, 3.5 + jag[k] * 4))); }
      ctx.closePath(); i = j;
    }
    ctx.fill();
    // The side of every summit that lies in shadow.
    ctx.fillStyle = `rgba(38,28,72,${0.19 - light.night * 0.06})`; ctx.beginPath();
    for (const peak of scenery!.peaks) {
      if (peak.end < a || peak.t > b) continue;
      const from = Math.round((peak.t + PRE) * rate), to = Math.min(end, Math.round((peak.end + PRE) * rate)), foot = peak.crease[peak.crease.length - 1];
      ctx.moveTo(this.X(peak.t, s), this.Y(peak.y));
      for (let i = from; i <= to; i += 2) ctx.lineTo(px(i), this.Y(base[i]));
      ctx.lineTo(px(to), this.Y(Math.min(base[to], foot[1])));
      for (let k = peak.crease.length - 1; k >= 0; k--) ctx.lineTo(this.X(peak.crease[k][0], s), this.Y(peak.crease[k][1]));
      ctx.closePath();
    }
    ctx.fill();
    // A bright paper edge.
    ctx.strokeStyle = `rgba(255,255,255,${0.42 - light.night * 0.26})`; ctx.lineWidth = 1.2; ctx.beginPath();
    let pen = false;
    for (let i = first; i <= last; i++) { if (base[i] <= 0.2) { pen = false; continue; } if (pen) ctx.lineTo(px(i), this.Y(base[i]) + 0.6); else ctx.moveTo(px(i), this.Y(base[i]) + 0.6); pen = true; }
    ctx.stroke();
    this.lakes(light, a, b, s);
    this.cover(0, light, s);
    this.stand(0, light, s);

    this.sea(light, a, b, s);
    for (const sheet of [1, 2, 3] as const) {
      const [from, to, i0, i1] = range(sheet);
      if (this.detail > 0) { outline(sheet, i0, i1, 3, 5); ctx.fillStyle = `rgba(26,22,54,${0.07 + light.night * 0.04})`; ctx.fill(); outline(sheet, i0, i1, 3, 2); ctx.fill(); }
      this.sheet(sheet, light, s, from, to, i0, i1, sheet === 1 ? 2 : 3);
      if (sheet === 1) this.fields(light, s);
      this.cover(sheet, light, s);
      this.stand(sheet, light, s);
    }
    // The foot of the picture rests in shade; the small globe sits on it.
    const shade = ctx.createLinearGradient(0, this.base, 0, this.h); shade.addColorStop(0, "rgba(18,16,48,0)"); shade.addColorStop(1, "rgba(18,16,48,.24)");
    ctx.fillStyle = shade; ctx.fillRect(-9, this.base, this.w + 18, this.h - this.base + 9);
  }

  /** What grows on a sheet, seen as an edge: canopies in the rain forest, tips in the taiga, hedges between fields. */
  private cover(sheet: 0 | 1 | 2 | 3, light: Light, s: number) {
    if (this.detail < 1) return;
    const { ctx, scenery } = this, { rate, sheets, runs, snow } = scenery!, [a, b] = this.span(s, sheet, 24), size = [1, 1.5, 2.2, 3.1][sheet], gap = (size * 0.86 * this.unit) / (this.pps * NEAR[sheet]);
    for (const run of runs) {
      if (run.to < a || run.from > b || !"tbf".includes(run.kind)) continue;
      const tones = LAND[run.kind], woods = run.kind !== "f", colour = (f: number) => css(mix(times(mix(tones[sheet], tones[Math.min(3, sheet + 1)], f), light.tint), light.haze, [0.08, 0.04, 0.02, 0][sheet]));
      for (let row = 0; row < (woods && sheet < 3 ? 2 : 1); row++) {
        ctx.fillStyle = colour(row ? 0.12 : 0.55); ctx.beginPath();
        for (let k = Math.ceil(Math.max(a, run.from) / gap); k * gap < Math.min(b, run.to); k++) {
          const roll = hash(k * 3.1 + row * 57 + sheet * 191), t = (k + (roll - 0.5) * 0.5) * gap;
          // Farmland keeps to a few hedges; woods leave clearings.
          if (hash(Math.floor(k / 9) + sheet * 31) < (woods ? 0.16 : 0.74)) continue;
          const v = sample(sheets[sheet], rate, t);
          if (v < -20 || (sheet === 0 && (v < 0.5 || v > sample(snow, 2, t) * 0.62))) continue;
          const x = this.X(t, s, sheet), y = this.Y(v - row * size * 0.75), r = size * this.unit * (0.5 + roll * 0.34);
          if (run.kind === "b") { ctx.moveTo(x - r * 0.72, y + r * 0.7); ctx.lineTo(x, y - r * 2.1); ctx.lineTo(x + r * 0.72, y + r * 0.7); }
          else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); }
        }
        ctx.fill();
      }
    }
  }

  /** Strips of fields on the slope in front. */
  private fields(light: Light, s: number) {
    if (this.detail < 1) return;
    const { ctx, scenery } = this, { rate, sheets, runs } = scenery!, [a, b] = this.span(s, 1, 60), wide = 0.34;
    for (const run of runs) {
      if (run.to < a || run.from > b || !"fmp".includes(run.kind)) continue;
      for (let k = Math.ceil(Math.max(a, run.from) / wide); (k + 1) * wide < Math.min(b, run.to); k++) {
        const roll = hash(k + 7.7);
        if (roll < 0.34) continue;
        const t0 = k * wide, t1 = t0 + wide * 0.94, lean = this.unit * (5 + 5 * hash(k + 99)), deep = this.unit * 9, y0 = this.Y(sample(sheets[1], rate, t0)), y1 = this.Y(sample(sheets[1], rate, t1)), x0 = this.X(t0, s), x1 = this.X(t1, s);
        ctx.fillStyle = roll < 0.56 ? `rgba(255,232,150,${0.17 - light.night * 0.12})` : roll < 0.78 ? "rgba(24,46,40,.1)" : `rgba(236,248,190,${0.12 - light.night * 0.08})`;
        ctx.beginPath(); ctx.moveTo(x0, y0 + 1); ctx.lineTo((x0 + x1) / 2, this.Y(sample(sheets[1], rate, (t0 + t1) / 2)) + 1); ctx.lineTo(x1, y1 + 1); ctx.lineTo(x1 - lean, y1 + deep); ctx.lineTo(x0 - lean, y0 + deep); ctx.closePath(); ctx.fill();
      }
    }
  }

  /** Trees, houses, animals and landmarks along one sheet, and the lights of the towns. */
  private stand(sheet: 0 | 1 | 2 | 3, light: Light, s: number) {
    const { ctx, scenery, sprites, route } = this, { rate, sheets, things } = scenery!, list = things[sheet], [a, b] = this.span(s, sheet, this.unit * 9);
    let i = 0, high = list.length;
    while (i < high) { const mid = (i + high) >> 1; if (list[mid].t < a) i = mid + 1; else high = mid; }
    for (; i < list.length && list[i].t < b; i++) {
      const thing = list[i], v = sample(sheets[sheet], rate, thing.t);
      if (v < (sheet ? -14 : 0.4)) continue;
      sprites!.put(ctx, thing.name, this.X(thing.t, s, sheet), this.Y(v - thing.sink), thing.size / this.dpr, light.night, thing.flip, sheet > 1);
    }
    if (sheet > 1 || light.night < 0.25) return;
    // City lights where they really shine at night.
    for (let k = Math.ceil(a / 0.045); k * 0.045 < b; k++) {
      const t = k * 0.045, power = glowAt(route!, t) / 9, roll = hash(k + sheet * 500);
      if (roll > power * 0.85 + (power > 0.05 ? 0.08 : 0)) continue;
      const v = sample(sheets[sheet], rate, t);
      if (v < (sheet ? -14 : 0.4)) continue;
      ctx.globalAlpha = light.night * (0.5 + 0.5 * hash(k + 40)); ctx.fillStyle = hash(k + 80) < 0.75 ? "#ffd789" : "#fff1cf";
      const r = this.unit * (0.12 + 0.13 * hash(k + 60)); ctx.fillRect(this.X(t, s, sheet) - r, this.Y(v - 0.3 - hash(k + 20) * 3.2) - r, 2 * r, 2 * r);
    }
    ctx.globalAlpha = 1;
  }

  /** Path of one strip of paper waves down to the end of the picture. */
  private waves(from: number, to: number, y: number, s: number, size: number, drift: number, speed = 1) {
    const { ctx } = this, long = size * 6.2, x0 = this.bx + (from - s) * this.pps, x1 = this.bx + (to - s) * this.pps, a = Math.max(-20, x0), b = Math.min(this.w + 20, x1);
    const offset = this.bx + (from - s) * this.pps * speed + (this.reduced ? 0 : this.now * drift), i = Math.floor((a - offset) / long);
    ctx.beginPath(); ctx.moveTo(a - long, this.h + 40); ctx.lineTo(a - long, y);
    for (let x = offset + i * long; x < b + long; x += long) { ctx.lineTo(x, y); ctx.quadraticCurveTo(x + long * 0.34, y + size * 0.55, x + long * 0.5, y + size * 0.1); ctx.quadraticCurveTo(x + long * 0.72, y - size * 1.05, x + long, y); }
    ctx.lineTo(b + 2 * long, this.h + 40); ctx.closePath();
  }

  /** A cut through the sea: paper waves above, the true sea bed as a shape below. */
  private sea(light: Light, a: number, b: number, s: number) {
    const { ctx, scenery, unit: u } = this, { rate, sheets, bowl, water, boats } = scenery!;
    for (const run of water) {
      if (run.to < a || run.from > b) continue;
      const first = clamp(Math.floor((Math.max(a, run.from) + PRE) * rate) - 3, 0, bowl.length - 1), last = clamp(Math.ceil((Math.min(b, run.to) + PRE) * rate) + 3, 0, bowl.length - 1), px = (i: number) => this.X(i / rate - PRE, s);
      const [pale, blue, dark] = WATER.map((c) => mix(times(c, light.tint), light.haze, 0.06)), from = run.from - 0.3, to = run.to + 0.3;
      const edge = () => { ctx.beginPath(); ctx.moveTo(px(first) - 2, this.Y(9)); for (let i = first; i <= last; i++) ctx.lineTo(px(i), Math.min(this.h + 40, this.Y(bowl[i] < 0 ? bowl[i] : 0.5))); ctx.lineTo(px(last) + 2, this.Y(9)); ctx.closePath(); };
      ctx.save(); edge(); ctx.clip();
      const fill = ctx.createLinearGradient(0, this.Y(0), 0, this.h);
      fill.addColorStop(0, css(pale)); fill.addColorStop(0.3, css(blue)); fill.addColorStop(1, css(dark));
      this.waves(from, to, this.Y(0.2), s, u * 0.62, 9); ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = `rgba(255,255,255,${0.66 - light.night * 0.4})`; ctx.lineWidth = Math.max(1.2, u * 0.3); ctx.stroke();
      ctx.restore();
      for (const boat of boats) {
        if (boat.t < Math.max(a - 0.5, run.from) || boat.t > Math.min(b + 0.5, run.to)) continue;
        const swell = this.reduced ? 0 : Math.sin(this.now * 1.6 + boat.t * 3), leap = boat.name === "dolphin" ? Math.max(-3, Math.sin(this.now * 2.1 + boat.t) * 3.4 - 0.4) : boat.name === "whale" || boat.name === "fluke" ? Math.sin(this.now * 0.7 + boat.t) * 1.6 - 0.5 : 0, x = this.X(boat.t, s);
        ctx.save(); ctx.beginPath(); ctx.rect(x - 60 * u, 0, 120 * u, this.Y(-1.2)); ctx.clip();
        ctx.translate(x, this.Y(-boat.sink + swell * 0.16 + leap)); if (!leap) ctx.rotate(swell * 0.03);
        this.sprites!.put(ctx, boat.name, 0, 0, boat.size / this.dpr, light.night, boat.flip); ctx.restore();
      }
      ctx.save(); edge(); ctx.clip();
      [[-1.1, 0.72, -13, 0.3, 1.04], [-3.4, 0.9, 8, 0.52, 1.1], [-6.4, 1.1, -7, 0.74, 1.2]].forEach(([depth, size, drift, f, speed], i) => {
        this.waves(from, to, this.Y(depth), s, u * size, drift, speed);
        ctx.fillStyle = css(f < 0.5 ? mix(pale, blue, f * 1.6) : mix(blue, dark, (f - 0.5) * 2), 0.92); ctx.fill();
        if (this.detail > 0) { ctx.strokeStyle = `rgba(255,255,255,${0.2 - i * 0.05})`; ctx.lineWidth = 1; ctx.stroke(); }
      });
      // The sea bed with its real depth.
      ctx.beginPath(); ctx.moveTo(px(first) - 2, this.h + 40);
      for (let i = first; i <= last; i += 2) ctx.lineTo(px(i), this.Y(sheets[0][i] - 1.5));
      ctx.lineTo(px(last) + 2, this.h + 40); ctx.closePath(); ctx.fillStyle = css(mix(dark, [12, 26, 62], 0.5), 0.72); ctx.fill();
      this.fish(run.from, run.to, a, b, s, light);
      ctx.restore();
    }
  }

  private fish(from: number, to: number, a: number, b: number, s: number, light: Light) {
    if (to - from < 1.4 || this.detail < 1) return;
    const { ctx, unit: u } = this; ctx.fillStyle = `rgba(214,240,246,${0.42 - light.night * 0.24})`; ctx.beginPath();
    for (let k = Math.ceil((from + 0.6) / 1.3); k * 1.3 < Math.min(to - 0.5, b); k++) {
      if (k * 1.3 < a - 1 || hash(k) < 0.3) continue;
      const left = hash(k + 5) < 0.5 ? -1 : 1, x0 = this.X(k * 1.3, s) + (this.reduced ? 0 : Math.sin(this.now * 0.35 + k) * 26), y0 = this.Y(-5 - hash(k + 9) * 5);
      for (let i = 0; i < 6; i++) { const x = x0 + ((i * 37) % 23) * u * 0.32, y = y0 + (((i * 53) % 17) - 8) * u * 0.18, r = u * 0.42; ctx.moveTo(x + r, y); ctx.ellipse(x, y, r, r * 0.45, 0, 0, 7); ctx.moveTo(x - left * r * 0.8, y); ctx.lineTo(x - left * r * 1.7, y - r * 0.5); ctx.lineTo(x - left * r * 1.7, y + r * 0.5); }
    }
    ctx.fill();
  }

  private lakes(light: Light, a: number, b: number, s: number) {
    const { ctx, scenery, route, unit: u } = this;
    for (const run of scenery!.runs) {
      if (run.kind !== "l" || run.to < a || run.from > b || run.to - run.from < 0.06) continue;
      const x0 = this.X(run.from, s), x1 = this.X(run.to, s), wide = x1 - x0, level = this.Y(groundAt(route!, (run.from + run.to) / 2)), deep = Math.min(u * 3.4, wide * 0.3), top = (t: number) => Math.max(level, this.Y(groundAt(route!, t)));
      ctx.beginPath(); ctx.moveTo(x0, top(run.from)); ctx.lineTo(x1, top(run.to)); ctx.quadraticCurveTo(x1 - wide * 0.12, level + deep, (x0 + x1) / 2, level + deep); ctx.quadraticCurveTo(x0 + wide * 0.12, level + deep, x0, top(run.from)); ctx.closePath();
      ctx.fillStyle = css(mix(times(WATER[0], light.tint), light.haze, 0.08)); ctx.fill();
      ctx.save(); ctx.clip(); this.waves(run.from, run.to, level + u * 1.1, s, u * 0.5, 7); ctx.fillStyle = css(times(WATER[1], light.tint), 0.8); ctx.fill(); ctx.restore();
      ctx.strokeStyle = `rgba(255,255,255,${0.6 - light.night * 0.35})`; ctx.lineWidth = Math.max(1, u * 0.22); ctx.beginPath(); ctx.moveTo(x0 + 2, level + 0.5); ctx.lineTo(x1 - 2, level + 0.5); ctx.stroke();
    }
  }

  // ---------- borders

  private pillFor(gate: Gate, code: string): Pill {
    const key = `${gate.sign}:${code}`;
    let pill = this.pills.get(key);
    if (pill) return pill;
    const { ctx, w } = this, size = w < 640 ? 15.5 : 18, most = Math.min(w * 0.4, 210), name = this.texts.name(code);
    ctx.font = `700 ${size}px ${this.family}`;
    const lines = splitName(name, most, (line) => ctx.measureText(line).width), width = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const flag = gate.sign === "both" ? size * 2.05 : 0;
    pill = gate.sign === "flag" ? { lines: [], w: size * 4.1, h: size * 2.9, size } : { lines, w: width + size * 1.5 + flag, h: size * (lines.length > 1 ? 2.75 : 1.95), size };
    this.pills.set(key, pill);
    return pill;
  }
  /** Where the label of a ring stands: on the ring, or at the edge of the screen while the ring is still outside. */
  private pillX(pill: Pill, x: number) { return Math.min(this.w - 12 - pill.w / 2, x); }

  /** Mast, ropes and the far half of the hoops; the paper in them bursts when the balloon flies through. */
  private gateBack(gate: Gate, sim: BalloonSim, s: number, light: Light) {
    const { ctx, w, unit: u } = this, x = this.X(gate.t, s), ry = gate.r * u, rx = ry * 0.36, done = this.passed.get(gate.index);
    if (x < -160) return;
    if (x < w + rx + 40) {
      const foot = this.Y(Math.max(0, groundAt(this.route!, gate.t))), topRing = this.Y(gate.rings[gate.rings.length - 1].y) - ry;
      // The border itself: a rope from the ground up through all hoops.
      ctx.strokeStyle = `rgba(255,250,240,${0.75 - light.night * 0.15})`; ctx.lineWidth = Math.max(1.2, u * 0.26); ctx.setLineDash([u * 1.1, u * 0.9]);
      ctx.beginPath(); ctx.moveTo(x, foot); ctx.lineTo(x, Math.max(0, topRing - u * 1.2)); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? "#d6453d" : "#fbf5e9"; ctx.fillRect(x - u * 0.34, foot - u * (0.9 * (i + 1)), u * 0.68, u * 0.92); }
      gate.rings.forEach((ring, i) => {
        const y = this.Y(ring.y), cloth = this.texts.cloth(ring.code), burst = done?.picked === i;
        if (!burst) {
          ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.clip();
          if (cloth && gate.sign !== "name") { const tall = ry * 2.02, wide = tall * 0.56; ctx.drawImage(cloth.picture, x - wide / 2, y - tall / 2, wide, tall); }
          else { ctx.fillStyle = "#f3e9d6"; ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2); }
          const shade = ctx.createLinearGradient(x - rx, 0, x + rx, 0); shade.addColorStop(0, "rgba(255,255,255,.3)"); shade.addColorStop(0.5, "rgba(255,255,255,0)"); shade.addColorStop(1, "rgba(30,24,60,.3)");
          ctx.fillStyle = shade; ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2); ctx.restore();
        }
        ctx.globalAlpha = done && !burst && i !== gate.right ? 0.55 : 1;
        drawHoop(ctx, x, y, rx, ry, 0, Math.max(3, u * 1.05), this.hoopColour(gate, i, done, sim)); ctx.globalAlpha = 1;
      });
    }
  }

  private hoopColour(gate: Gate, i: number, done: Passed | undefined, sim: BalloonSim) {
    if (done) return i === gate.right ? GOOD : done.picked === i ? BAD : "";
    return sim.next === gate.index && sim.caught === i ? GOLD : "";
  }

  /** The near half of the hoops, in front of the balloon but behind the labels. */
  private gateFront(gate: Gate, sim: BalloonSim, s: number) {
    const { ctx, w, h, unit: u } = this, x = this.X(gate.t, s), ry = gate.r * u, rx = ry * 0.36;
    if (x < -120 || x > w + rx + 40) return;
    const done = this.passed.get(gate.index);
    gate.rings.forEach((ring, i) => {
      const y = this.Y(ring.y), pill = this.pillFor(gate, ring.code), show = this.labelShow(gate, i, sim, s);
      ctx.save();
      if (show.alpha > 0.5) { const px = this.pillX(pill, x); ctx.beginPath(); ctx.rect(-20, -20, w + 40, h + 40); ctx.roundRect(px - pill.w / 2, y + show.drop - pill.h / 2, pill.w, pill.h, Math.min(13, pill.h * 0.36)); ctx.clip("evenodd"); }
      ctx.globalAlpha = done && done.picked !== i && i !== gate.right ? 0.55 : 1;
      drawHoop(ctx, x, y, rx, ry, 1, Math.max(3, u * 1.05), this.hoopColour(gate, i, done, sim));
      ctx.restore();
    });
  }

  /** How a label looks right now: it slides in, gives way to the balloon and tells afterwards what was right. */
  private labelShow(gate: Gate, i: number, sim: BalloonSim, s: number) {
    const { w } = this, done = this.passed.get(gate.index), hidden = { alpha: 0, slide: 0, drop: 0, size: 1, good: false, bad: false };
    if (done) {
      const good = i === gate.right, bad = !good && done.picked === i;
      if (done.picked === i && done.ok) return hidden;
      return { alpha: good ? 1 : bad ? 1 - smooth((done.age - 0.7) / 0.5) : 0.4 * (1 - smooth(done.age / 0.6)), slide: 0, drop: bad ? Math.min(40, done.age * done.age * 40) : 0, size: 1, good, bad };
    }
    if (gate.index !== sim.next) return hidden;
    const near = (gate.t - s) * this.pps, sight = 2 * w + 60, before = this.passed.get(gate.index - 1);
    let alpha = smooth(Math.min((sight - near) / (w * 0.22), before ? (before.age - 0.9) / 0.4 : 1, 1 - this.fall / 0.4));
    const slide = (1 - alpha) * 70;
    // The wind has the balloon: the label of its ring makes room.
    const size = sim.caught === i ? clamp((near / this.pps - 0.16) / 0.3) : 1;
    if (sim.caught === i) alpha *= size;
    return { alpha, slide, drop: 0, size: 0.7 + size * 0.3, good: false, bad: false };
  }

  private labels(gate: Gate, sim: BalloonSim, s: number) {
    const { ctx, w, unit: u } = this, x = this.X(gate.t, s);
    if (x < -160) return;
    gate.rings.forEach((ring, i) => {
      const { alpha, slide, drop, size, good, bad } = this.labelShow(gate, i, sim, s);
      if (alpha <= 0.01) return;
      const pill = this.pillFor(gate, ring.code), { w: pw, h: ph } = pill, px = this.pillX(pill, x), r = Math.min(13, ph * 0.36), cloth = this.texts.cloth(ring.code);
      if (px < -pw) return;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(px + slide, this.Y(ring.y) + drop); if (size !== 1) ctx.scale(size, size); if (bad) ctx.rotate(Math.min(0.3, drop * 0.02));
      ctx.fillStyle = "rgba(22,20,54,.26)"; ctx.beginPath(); ctx.roundRect(-pw / 2 + 1.5, -ph / 2 + 3, pw, ph, r); ctx.fill();
      ctx.fillStyle = good ? GOOD : bad ? BAD : PAPER; ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, r); ctx.fill();
      // While the ring is outside the picture, the label points to it.
      if (x > w + gate.r * u * 0.1 && !good && !bad) { ctx.beginPath(); ctx.moveTo(pw / 2 - 1, -6); ctx.lineTo(pw / 2 + 7, 0); ctx.lineTo(pw / 2 - 1, 6); ctx.closePath(); ctx.fill(); }
      let tx = 0;
      if (gate.sign !== "name" && cloth) {
        const fh = gate.sign === "flag" ? ph - 10 : pill.size * 1.16, fw = fh * 1.5, fx = gate.sign === "flag" ? -fw / 2 : -pw / 2 + pill.size * 0.62;
        ctx.save(); ctx.beginPath(); ctx.roundRect(fx, -fh / 2, fw, fh, 3); ctx.clip(); ctx.drawImage(cloth.picture, fx, -fh / 2, fw, fh); ctx.restore();
        ctx.strokeStyle = "rgba(30,26,60,.28)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(fx, -fh / 2, fw, fh, 3); ctx.stroke();
        tx = gate.sign === "both" ? (fw + pill.size * 0.5) / 2 : 0;
      }
      if (gate.sign !== "flag") {
        ctx.fillStyle = good || bad ? "#ffffff" : INK; ctx.font = `700 ${pill.size}px ${this.family}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        pill.lines.forEach((line, k) => ctx.fillText(line, tx, (k - (pill.lines.length - 1) / 2) * pill.size * 1.1 + 1));
      }
      ctx.restore();
    });
  }

  /** The field where the journey ends: a mark on the ground, pennants in the colours of the country, people who wave. */
  private welcome(light: Light, s: number) {
    const { ctx, unit: u, now } = this, route = this.route!, at = route.total, x = this.X(at, s), wide = 13 * u;
    if (this.course!.end < at || x - wide > this.w + 10 || x + wide < -10) return;
    const flag = this.texts.cloth(route.legs[route.legs.length - 1].c)?.colours ?? [BAD, GOLD], colours = [...flag, ...(flag.length < 3 ? [PAPER] : [])], paint = (colour: string) => css(times(hex(colour), light.tint));
    const foot = (dx: number) => this.Y(groundAt(route, at + dx / this.pps)), move = this.reduced ? 0 : 1;
    [[7.6, BAD], [5.4, PAPER], [3.1, BAD]].forEach(([r, colour]) => { ctx.fillStyle = paint(colour as string); ctx.beginPath(); ctx.ellipse(x, foot(0) + u * 0.5, (r as number) * u, (r as number) * u * 0.13, Math.atan2(foot(3 * u) - foot(-3 * u), 6 * u), 0, 7); ctx.fill(); });
    const left = foot(-wide) - 14 * u, right = foot(wide) - 14 * u, sag = (f: number) => left + (right - left) * f + Math.sin(Math.PI * f) * 4.4 * u;
    ctx.strokeStyle = paint("#8a5a3c"); ctx.lineWidth = u * 0.62; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x - wide, foot(-wide) + u); ctx.lineTo(x - wide, left - u); ctx.moveTo(x + wide, foot(wide) + u); ctx.lineTo(x + wide, right - u); ctx.stroke();
    ctx.strokeStyle = paint(PAPER); ctx.lineWidth = Math.max(1, u * 0.2); ctx.beginPath(); for (let f = 0; f <= 1.001; f += 0.1) ctx.lineTo(x - wide + 2 * wide * f, sag(f)); ctx.stroke();
    for (let i = 0; i < 14; i++) {
      const a = (i + 0.12) / 14, b = (i + 0.88) / 14, wave = Math.sin(now * 3 + i * 0.9) * u * 0.35 * move;
      ctx.fillStyle = paint(colours[i % colours.length]); ctx.beginPath(); ctx.moveTo(x - wide + 2 * wide * a, sag(a)); ctx.lineTo(x - wide + 2 * wide * b, sag(b)); ctx.lineTo(x - wide + wide * (a + b) + wave, sag((a + b) / 2) + 2.5 * u); ctx.closePath(); ctx.fill();
    }
    [-11, -9.4, -7.9, 7.6, 9.2, 10.8].forEach((dx, i) => {
      const hop = Math.abs(Math.sin(now * (this.party ? 6.5 : 3) + i * 1.7)) * (this.party ? 1.3 : 0.25) * move, px = x + dx * u, py = foot(dx * u) - hop * u + u * 0.2, arm = 0.5 + 0.35 * Math.sin(now * 7 + i * 2.1) * move;
      ctx.strokeStyle = ctx.fillStyle = paint(["#d6584a", "#2f6f9f", "#e2a23b", "#4b8f6b", "#a4527d", "#e6e0d2"][i]);
      ctx.beginPath(); ctx.moveTo(px - u * 0.72, py); ctx.lineTo(px - u * 0.4, py - u * 1.9); ctx.lineTo(px + u * 0.4, py - u * 1.9); ctx.lineTo(px + u * 0.72, py); ctx.closePath(); ctx.fill();
      ctx.lineWidth = u * 0.3; ctx.beginPath(); ctx.moveTo(px - u * 0.3, py - u * 1.6); ctx.lineTo(px - u * (0.7 + arm * 0.4), py - u * 2.9); ctx.moveTo(px + u * 0.3, py - u * 1.6); ctx.lineTo(px + u * (1.1 - arm * 0.4), py - u * 2.9); ctx.stroke();
      ctx.fillStyle = paint(["#f0c39c", "#8a5a3c", "#d99f74"][i % 3]); ctx.beginPath(); ctx.arc(px, py - u * 2.4, u * 0.56, 0, 7); ctx.fill();
    });
  }

  // ---------- things in the air

  private extras(sim: BalloonSim, s: number, light: Light) {
    const { ctx, course, unit: u } = this, [a, b] = this.span(s, 0, 50), still = this.reduced;
    course!.stars.forEach((star, i) => {
      if (sim.starTaken[i] || star.t < a || star.t > b) return;
      drawStar(ctx, this.X(star.t, s), this.Y(star.y) + (still ? 0 : Math.sin(this.now * 2.4 + i) * u * 0.25), u * 1.8, still ? 0 : Math.sin(this.now * 1.4 + i * 0.7) * 0.22, light.night);
    });
    course!.cards.forEach((card, i) => {
      if (sim.cardTaken[i] || card.t < a || card.t > b) return;
      const x = this.X(card.t, s), size = Math.max(u, 4.6), wave = still ? 0 : Math.sin(this.now * 1.9 + card.t), y = this.Y(card.y) + wave * u * 0.5;
      const glow = ctx.createRadialGradient(x, y, size * 2, x, y, size * 8); glow.addColorStop(0, "rgba(255,226,150,.55)"); glow.addColorStop(1, "rgba(255,226,150,0)");
      ctx.fillStyle = glow; ctx.fillRect(x - size * 8, y - size * 8, size * 16, size * 16);
      drawPostcard(ctx, card.place, x, y, size, -0.1 + wave * 0.04);
    });
    for (const cloud of course!.clouds) {
      const x = this.X(cloud.t, s), rx = Math.max(cloud.rx * this.pps, cloud.ry * u * 1.25), ry = cloud.ry * u;
      if (x < -rx * 1.5 || x > this.w + rx * 1.5) continue;
      drawStorm(ctx, x, this.Y(cloudY(cloud, sim.clock)), rx, ry, (this.now * 0.62 + cloud.phase * 7) % 1, light.night, still);
    }
  }

  /** Threads of wind that show how fast the journey goes. */
  private streaks(s: number, light: Light) {
    if (this.reduced || this.detail < 1) return;
    const { ctx, w } = this; ctx.strokeStyle = `rgba(255,255,255,${0.3 - light.night * 0.14})`; ctx.lineWidth = 1.4; ctx.lineCap = "round"; ctx.beginPath();
    for (let i = 0; i < 6; i++) { const span = w * 1.7, x = ((((i * 0.37 * span - s * this.pps * (1.25 + i * 0.05)) % span) + span) % span) - w * 0.3, y = this.top + (this.base - this.top) * (0.12 + ((i * 53) % 70) / 100), long = 40 + ((i * 31) % 60); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + long * 0.5, y - 3, x + long, y); }
    ctx.stroke();
  }

  // ---------- the envelope and what flies off it

  /** Puts the flag of the country below on the envelope; at a border the next one rolls in. */
  private dressUp() {
    const { roll, texts } = this;
    if (roll) {
      const from = texts.cloth(roll.from), to = texts.cloth(roll.to), f = smooth((roll.age - 0.05) / 0.85);
      if (f >= 1 || !from || !to) this.roll = null;
      else { this.envelope.dress(from, to, f); this.worn = ""; return; }
    }
    if (!this.wanted || this.wanted === this.worn) return;
    const cloth = texts.cloth(this.wanted);
    if (cloth) { this.envelope.dress(cloth); this.worn = this.wanted; }
  }

  private particles() {
    const { ctx } = this;
    for (const b of this.bits) {
      const f = b.age / b.life; ctx.globalAlpha = f > 0.7 ? (1 - f) / 0.3 : 1; ctx.fillStyle = b.colour;
      if (b.kind === "paper") { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.angle * 1.7))); ctx.fillRect(-b.size / 2, -b.size * 0.36, b.size, b.size * 0.72); ctx.restore(); }
      else { if (b.kind === "puff") ctx.globalAlpha *= 0.6; ctx.beginPath(); ctx.arc(b.x, b.y, b.size * (b.kind === "puff" ? 0.6 + f : 1 - f * 0.5), 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (const p of this.pops) { const f = p.age / 1.1; ctx.globalAlpha = 1 - smooth((f - 0.55) / 0.45); ctx.font = `700 ${22 + 6 * smooth(f * 6)}px ${this.display}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(26,24,60,.55)"; ctx.strokeText(p.text, p.x + 34, p.y - f * 46); ctx.fillStyle = "#ffffff"; ctx.fillText(p.text, p.x + 34, p.y - f * 46); }
    ctx.globalAlpha = 1;
  }

  /** Fine paper grain and slightly darker corners hold the picture together. */
  private edges() {
    const c = document.createElement("canvas"); c.width = this.canvas.width; c.height = this.canvas.height;
    const v = c.getContext("2d")!, g = v.createRadialGradient(c.width / 2, c.height * 0.46, 0, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) / 2);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(18,16,48,${(0.25 * (i / 8) ** 3.2).toFixed(4)})`);
    v.fillStyle = g; v.fillRect(0, 0, c.width, c.height);
    const grain = document.createElement("canvas"); grain.width = grain.height = 192;
    const n = grain.getContext("2d")!, image = n.createImageData(192, 192);
    for (let i = 0; i < image.data.length; i += 4) { const x = hash(i * 0.37), y = hash(i * 0.11 + 5); image.data[i] = image.data[i + 1] = image.data[i + 2] = x < 0.5 ? 20 : 255; image.data[i + 3] = y * y * 9; }
    n.putImageData(image, 0, 0); v.fillStyle = v.createPattern(grain, "repeat")!; v.fillRect(0, 0, c.width, c.height);
    return c;
  }
}
