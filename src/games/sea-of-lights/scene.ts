import { createSeededRandom } from "@/lib/random";
import type { Label } from "./labels";
import { FLAME, drawBowl, drawFlame, drawPowder, makeHalo } from "./lamp-art";
import { inside, type Layout, type Point } from "./layout";
import { has, type Bits } from "./lights";

/** What the picture shows besides the lamps. */
export interface View {
  /** Countries tapped an odd number of times: a ring of powder lies around their lamp. */
  powder: Bits;
  /** Under the finger, the mouse or the keyboard. */
  focus: number | null;
  /** Neighbours of the focused country that lines lead to. */
  lines: readonly number[];
  hint: number | null;
}

/** Milliseconds between two lamps of one tap. */
export const STEP = 40;
const RISE = 340, FALL = 260, FLASH = 620, SMOKE = 620, WAVE = 1050, EMBER = 1100;

type Rgb = readonly [number, number, number];
/** The light on the ground, from the lamp outwards. */
const WARM: readonly (readonly [number, Rgb])[] = [[0, [255, 222, 146]], [0.2, [255, 193, 92]], [0.55, [238, 141, 52]], [1, [184, 82, 32]]];
const rgba = ([r, g, b]: Rgb, alpha = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha})`;
function warm(at: number): Rgb {
  for (let i = 1; i < WARM.length; i++) {
    const [from, a] = WARM[i - 1], [to, b] = WARM[i];
    if (at <= to) { const k = (at - from) / (to - from); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  }
  return WARM[WARM.length - 1][1];
}

/** Width of the soft edge of light that grows or shrinks, as a share of its reach. */
const SOFT = 0.34;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const easeOut = (k: number) => 1 - (1 - k) ** 3;
/** Shoots a little beyond and comes back, like a flame that catches. */
const catches = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;

/** One lamp on its way from one state to the other. */
interface Light { from: number; to: 0 | 1; at: number }

export class LampScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base = document.createElement("canvas");
  /** Base with the light on the land, the borders and the names: only painted anew while something changes. */
  private readonly still = document.createElement("canvas");
  private readonly bowls = [document.createElement("canvas"), document.createElement("canvas")];
  private halo: HTMLCanvasElement | null = null;
  private layout: Layout | null = null;
  private labels: readonly Label[] = [];
  private shapes: Path2D[] = [];
  private lines: Path2D[] = [];
  private lakes = new Path2D();
  private outline = new Path2D();
  private lights: Light[] = [];
  private view: View = { powder: 0, focus: null, lines: [], hint: null };
  private rings = new Map<number, number>();
  private flash: { index: number; at: number } | null = null;
  private smoke: { index: number; at: number }[] = [];
  private feast: { from: Point; at: number; far: number; /** When the light reached each lamp. */ met: Map<number, number>; /** The wave is over: the glow of the borders is part of the still picture. */ settled: boolean } | null = null;
  private lanterns: { x: number; y: number; size: number; seed: number }[] = [];
  private ratio = 1;
  private frame = 0;
  private stale = true;
  private drawn = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: { font: string; reduced: boolean }) {
    this.ctx = canvas.getContext("2d")!;
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy() { cancelAnimationFrame(this.frame); }

  /** A new board or a new size: everything is there at once. */
  setLayout(layout: Layout, labels: readonly Label[], dark: Bits) {
    this.layout = layout; this.labels = labels;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(layout.width * this.ratio), h = Math.round(layout.height * this.ratio);
    for (const canvas of [this.canvas, this.base, this.still]) { canvas.width = w; canvas.height = h; }
    const path = (rings: readonly Point[][], closed: boolean) => { const shape = new Path2D(); for (const ring of rings) { ring.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y))); if (closed) shape.closePath(); } return shape; };
    this.shapes = layout.spots.map((spot) => path(spot.rings, true));
    this.lines = layout.borders.map((border) => path(border.lines, false));
    this.lakes = path(layout.lakes, true);
    this.outline = new Path2D(); for (const shape of this.shapes) this.outline.addPath(shape);
    this.lights = layout.spots.map((_, index) => ({ from: has(dark, index) ? 0 : 1, to: has(dark, index) ? 0 : 1, at: 0 }));
    this.rings.clear(); this.smoke = []; this.flash = null; this.feast = null;
    for (const [lit, canvas] of this.bowls.entries()) {
      canvas.width = Math.ceil(layout.lamp * 1.24 * this.ratio); canvas.height = Math.ceil(layout.lamp * 0.92 * this.ratio);
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(this.ratio, 0, 0, this.ratio, canvas.width / 2, canvas.height / 2);
      drawBowl(ctx, layout.lamp, lit === 1);
    }
    this.halo = makeHalo(layout.lamp * 1.9, this.ratio);
    const random = createSeededRandom(`water:${layout.spots.map((spot) => spot.code).join("")}`);
    this.lanterns = Array.from({ length: 90 }, () => ({ x: random() * layout.width, y: random() * layout.height, size: 0.7 + random() * 0.9, seed: random() * 20 }))
      .filter(({ x, y }) => !inside(layout.land, x, y));
    this.paintBase();
    this.wake();
  }

  setView(view: View, now = performance.now()) {
    for (let index = 0; index < this.lights.length; index++) {
      if (has(view.powder, index) && !this.rings.has(index)) this.rings.set(index, now);
      if (!has(view.powder, index)) this.rings.delete(index);
    }
    this.view = view;
    this.wake();
  }

  /** The lamps that change, in the order in which the change runs through the map. */
  switchLamps(order: readonly number[], origin: number | null) {
    const now = performance.now(), { reduced } = this.options;
    order.forEach((index, step) => {
      const at = reduced ? 0 : now + step * STEP, to = this.lights[index].to ? 0 : 1;
      this.lights[index] = { from: reduced ? to : this.level(index, now), to, at };
      this.smoke = this.smoke.filter((puff) => puff.index !== index);
      if (!to && !reduced) this.smoke.push({ index, at });
    });
    if (origin !== null && !reduced) this.flash = { index: origin, at: now };
    this.feast = null;
    this.wake();
  }

  /** All lamps are lit: light runs from here over every border. */
  celebrate(origin: number, wait: number) {
    if (!this.layout) return;
    const { spots, width, height } = this.layout, from = spots[origin].lamp;
    const far = Math.max(...spots.flatMap((spot) => spot.rings.flat().filter(([x, y]) => x >= 0 && y >= 0 && x <= width && y <= height).map(([x, y]) => Math.hypot(x - from[0], y - from[1]))));
    this.feast = { from, far, at: this.options.reduced ? -1e6 : performance.now() + wait, met: new Map(), settled: this.options.reduced };
    this.wake();
  }

  private wake() { this.stale = true; if (this.options.reduced && !this.frame) this.frame = requestAnimationFrame(this.tick); }

  private level(index: number, now: number): number {
    const { from, to, at } = this.lights[index], k = clamp01((now - at) / (to ? RISE : FALL));
    return from + (to - from) * easeOut(k);
  }

  private readonly tick = (now: number) => {
    // Without motion a picture is only drawn when something is new.
    this.frame = this.options.reduced ? 0 : requestAnimationFrame(this.tick);
    if (!this.layout) return;
    const moving = this.lights.some((light) => now < light.at + RISE + 40);
    const busy = moving || this.stale || (this.feast !== null && now < this.feast.at + 4 * WAVE) || this.flash !== null || this.smoke.length > 0 || this.view.hint !== null;
    // Flames alone are content with half the frames.
    if (!busy && now - this.drawn < 30) return;
    this.drawn = now;
    if (moving || this.stale) this.paintStill(now);
    this.stale = false;
    this.paint(now, this.options.reduced ? 0 : now / 1000);
  };

  private paintBase() {
    const { width, height, land } = this.layout!, ctx = this.base.getContext("2d")!;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    const sea = ctx.createLinearGradient(0, 0, 0, height);
    sea.addColorStop(0, "#0c0a2b"); sea.addColorStop(1, "#191046");
    ctx.fillStyle = sea; ctx.fillRect(0, 0, width, height);
    const ground = new Path2D();
    for (const ring of land) { ring.forEach(([x, y], i) => (i ? ground.lineTo(x, y) : ground.moveTo(x, y))); ground.closePath(); }
    ctx.fillStyle = "#1c1652"; ctx.fill(ground);
    ctx.strokeStyle = "rgba(148,138,232,.28)"; ctx.lineWidth = 1; ctx.stroke(ground);
    ctx.save();
    ctx.shadowColor = "rgba(4,2,24,.75)"; ctx.shadowBlur = 16 * this.ratio; ctx.shadowOffsetY = 5 * this.ratio;
    const earth = ctx.createLinearGradient(0, 0, width, height);
    earth.addColorStop(0, "#40368f"); earth.addColorStop(1, "#30277a");
    ctx.fillStyle = earth; ctx.fill(this.outline);
    ctx.restore();
    ctx.strokeStyle = "rgba(178,168,255,.5)"; ctx.lineWidth = 1.1; ctx.stroke(this.outline);
  }

  private paintStill(now: number) {
    const { spots, borders } = this.layout!, ctx = this.still.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.base, 0, 0);
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    const levels = spots.map((_, index) => this.level(index, now));
    levels.forEach((level, index) => {
      if (level <= 0) return;
      const [x, y] = spots[index].lamp, glow = ctx.createRadialGradient(x, y, 0, x, y, this.glow(index)), edge = level * (1 + SOFT) - SOFT;
      for (const [at, color] of WARM) if (at < edge) glow.addColorStop(at, rgba(color));
      if (edge < 1) { const rim = warm(Math.max(0, edge) + SOFT / 2), solid = clamp01(edge); glow.addColorStop(solid, rgba(warm(solid), edge < 0 ? 1 + edge / SOFT : 1)); glow.addColorStop(clamp01(edge + SOFT), rgba(rim, 0)); }
      ctx.fillStyle = glow; ctx.fill(this.shapes[index]);
      ctx.strokeStyle = `rgba(255,232,178,${0.6 * level})`; ctx.lineWidth = 1.2; ctx.stroke(this.shapes[index]);
    });
    ctx.fillStyle = "#130d3c"; ctx.fill(this.lakes);
    ctx.lineJoin = ctx.lineCap = "round";
    borders.forEach(({ a, b }, index) => {
      const both = Math.min(levels[a], levels[b]);
      ctx.strokeStyle = both > 0.5 ? "#6d2b10" : "#120a3a"; ctx.lineWidth = 2.6; ctx.stroke(this.lines[index]);
    });
    this.paintMarks(ctx);
    if (this.feast?.settled) this.paintGlow(ctx, "rgba(255,228,156,.8)");
    const { text } = this.layout!;
    ctx.font = `600 ${text}px ${this.options.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 3.4;
    for (const { index, lines, x, y, box, sign } of this.labels) {
      if (sign) {
        // It belongs to the lamp, so it goes on and off with it.
        const lit = levels[index] > 0.5;
        ctx.fillStyle = "rgba(15,9,50,.86)"; ctx.beginPath(); ctx.roundRect(box[0], box[1], box[2] - box[0], box[3] - box[1], 7); ctx.fill();
        ctx.fillStyle = lit ? "#ffd78a" : "#e2deff";
        lines.forEach((line, row) => ctx.fillText(line, x, y + (row - (lines.length - 1) / 2) * text * 1.15));
        continue;
      }
      const { rings, lamp } = spots[index], onLand = inside(rings, x, y);
      const lit = onLand && (levels[index] * (1 + SOFT) - SOFT / 2) * this.glow(index) > Math.hypot(x - lamp[0], y - lamp[1]);
      // The outline has the colour of the ground: it only shows where a name crosses a border.
      ctx.strokeStyle = lit ? "rgba(255,190,96,.85)" : onLand ? "rgba(54,45,132,.9)" : "rgba(17,12,54,.8)";
      ctx.fillStyle = lit ? "#431804" : "#e2deff";
      lines.forEach((line, row) => { const at = y + (row - (lines.length - 1) / 2) * text * 1.15; ctx.strokeText(line, x, at); ctx.fillText(line, x, at); });
    }
  }

  /** The country under the finger, its ways to the neighbours and the one a hint points to. */
  private paintMarks(ctx: CanvasRenderingContext2D) {
    const { spots, lamp } = this.layout!, { focus, hint, lines } = this.view;
    if (hint !== null) { ctx.fillStyle = "rgba(255,240,196,.2)"; ctx.fill(this.shapes[hint]); }
    if (focus === null) return;
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fill(this.shapes[focus]);
    ctx.strokeStyle = "#fff0c4"; ctx.lineWidth = 2.2; ctx.stroke(this.shapes[focus]);
    if (!lines.length) return;
    ctx.save();
    ctx.setLineDash([0.1, 7.5]);
    const [x, y] = spots[focus].lamp, ways = new Path2D();
    for (const other of lines) {
      const [ox, oy] = spots[other].lamp, far = Math.hypot(ox - x, oy - y), skip = Math.min(far * 0.36, lamp * 0.64);
      ways.moveTo(x + ((ox - x) / far) * skip, y + ((oy - y) / far) * skip); ways.lineTo(ox - ((ox - x) / far) * skip, oy - ((oy - y) / far) * skip);
    }
    ctx.strokeStyle = "rgba(38,12,28,.75)"; ctx.lineWidth = 6; ctx.stroke(ways);
    ctx.strokeStyle = "#fff4d2"; ctx.lineWidth = 3.6; ctx.stroke(ways);
    ctx.setLineDash([]);
    for (const other of lines) for (const [color, width] of [["rgba(38,12,28,.6)", 4.4], ["#fff4d2", 2.2]] as const) {
      const [ox, oy] = spots[other].lamp;
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(ox, oy + lamp * 0.2, lamp * 0.66, lamp * 0.27, 0, 0, 7); ctx.stroke();
    }
    ctx.restore();
  }

  /** How far the light of a lamp reaches: as far as its country, but not endlessly. */
  private glow(index: number) {
    const { spots, width, height } = this.layout!, room = Math.min(width, height);
    return Math.max(room * 0.12, Math.min(spots[index].reach, room * 0.5));
  }

  private paint(now: number, time: number) {
    const { ctx, ratio } = this, { spots, borders, lamp } = this.layout!, { hint } = this.view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.still, 0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineJoin = ctx.lineCap = "round";

    if (this.flash) {
      const k = (now - this.flash.at) / FLASH;
      if (k >= 1) this.flash = null;
      else {
        ctx.strokeStyle = `rgba(255,226,150,${(1 - k) ** 1.5})`; ctx.lineWidth = 3.4;
        for (const [index, { a, b }] of borders.entries()) if (a === this.flash.index || b === this.flash.index) ctx.stroke(this.lines[index]);
      }
    }
    const wave = this.feast ? this.paintWave(now, time) : null;

    for (const [index, since] of this.rings) drawPowder(ctx, spots[index].lamp[0], spots[index].lamp[1] + lamp * 0.2, lamp * 0.72, this.options.reduced ? 1 : clamp01((now - since) / 420));

    if (hint !== null) this.paintHint(spots[hint].lamp, time);

    const levels = spots.map((_, index) => this.level(index, now));
    ctx.globalCompositeOperation = "lighter";
    levels.forEach((level, index) => {
      if (level <= 0 || !this.halo) return;
      const [x, y] = this.wick(index), breath = time ? 1 + 0.05 * Math.sin(time * 6.1 + index * 2.4) : 1, size = lamp * 3.8 * breath * (0.6 + 0.4 * level) * (1 + 0.35 * (wave?.(index) ?? 0));
      ctx.globalAlpha = level * 0.85;
      ctx.drawImage(this.halo, x - size / 2, y - size / 2, size, size);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";

    spots.forEach(({ lamp: [x, y] }, index) => {
      const [out, lit] = this.bowls, w = out.width / ratio, h = out.height / ratio, level = levels[index];
      if (level < 1) ctx.drawImage(out, x - w / 2, y - h / 2, w, h);
      if (level > 0) { ctx.globalAlpha = level; ctx.drawImage(lit, x - w / 2, y - h / 2, w, h); ctx.globalAlpha = 1; }
      if (level > 0.02) { const [wx, wy] = this.wick(index); drawFlame(ctx, wx, wy, lamp * 0.62 * (this.lights[index].to ? catches(level) : level) * (1 + 0.6 * (wave?.(index) ?? 0)), time, index + 1); }
    });

    if (this.feast && time) for (const [index, since] of this.feast.met) {
      const [x, y] = this.wick(index);
      for (let i = 0; i < 6; i++) {
        const own = (now - since - i * 90) / EMBER;
        if (own <= 0 || own >= 1) continue;
        ctx.fillStyle = `rgba(255,${200 + i * 8},${110 + i * 14},${(1 - own) ** 1.3})`;
        ctx.beginPath(); ctx.arc(x + Math.sin(own * 4 + i * 2.1 + index) * lamp * (0.1 + own * 0.34), y - lamp * (0.4 + easeOut(own) * 1.35), lamp * 0.035 * (1.4 - own), 0, 7); ctx.fill();
      }
    }

    this.smoke = this.smoke.filter(({ index, at }) => {
      const k = (now - at) / SMOKE;
      if (k >= 1) return false;
      if (k <= 0) return true;
      const [x, y] = this.wick(index);
      for (let i = 0; i < 3; i++) {
        const own = clamp01(k * 1.35 - i * 0.16);
        ctx.fillStyle = `rgba(214,206,250,${0.55 * (1 - own) * (own > 0 ? 1 : 0)})`;
        ctx.beginPath(); ctx.arc(x + Math.sin(own * 5 + i) * lamp * 0.09, y - lamp * (0.1 + own * 0.85), lamp * (0.06 + own * 0.13), 0, 7); ctx.fill();
      }
      return true;
    });
  }

  /** Rings on the ground around the lamp a hint points to. They lie flat, so the name below stays readable. */
  private paintHint([x, y]: Point, time: number) {
    const { ctx } = this, { lamp } = this.layout!, wide = Math.max(17, lamp * 0.82), beat = (time * 0.8) % 1;
    const ring = (grow: number, color: string, width: number) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(x, y + lamp * 0.14, wide * grow, wide * 0.4 * grow, 0, 0, 7); ctx.stroke(); };
    if (time) ring(1 + beat * 0.9, `rgba(255,243,205,${0.8 * (1 - beat)})`, 2.6);
    ring(1, "rgba(38,12,28,.7)", 6.4); ring(1, "#fff3cd", 3.4);
  }

  private wick(index: number): Point {
    const { spots, lamp } = this.layout!, [x, y] = spots[index].lamp;
    return [x + FLAME[0] * lamp, y + FLAME[1] * lamp];
  }

  private paintGlow(ctx: CanvasRenderingContext2D, color: CanvasGradient | string) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineJoin = ctx.lineCap = "round";
    ctx.globalAlpha = 0.28; ctx.lineWidth = 8; for (const line of this.lines) ctx.stroke(line);
    ctx.globalAlpha = 1; ctx.lineWidth = 2.6; for (const line of this.lines) ctx.stroke(line);
    ctx.globalAlpha = 0.8; ctx.lineWidth = 1.8; ctx.stroke(this.outline);
    ctx.restore();
  }

  /** The feast: a ring of light runs outwards, the borders stay bright behind it and little lights appear on the water. */
  private paintWave(now: number, time: number): ((index: number) => number) | null {
    const { ctx, feast } = this, { width, height, spots, lamp } = this.layout!;
    if (!feast) return null;
    const [x, y] = feast.from, k = (now - feast.at) / WAVE;
    if (k <= 0) return null;
    // Fast at first, then slower, and on over the water until it has left the picture.
    const front = Math.min(2 * (width + height), feast.far * (k < 1 ? k * (1.45 - 0.45 * k) : 0.45 + 0.55 * k)), edge = front + 26, band = 90, at = (distance: number) => clamp01(distance / edge);
    const light = ctx.createRadialGradient(x, y, 0, x, y, edge), sheen = ctx.createRadialGradient(x, y, 0, x, y, edge);
    light.addColorStop(0, "rgba(255,228,156,.8)"); light.addColorStop(at(front - band), "rgba(255,228,156,.8)"); light.addColorStop(at(front), "rgba(255,253,236,1)"); light.addColorStop(1, "rgba(255,240,200,0)");
    sheen.addColorStop(0, "rgba(255,214,130,0)"); sheen.addColorStop(at(front - band * 1.4), "rgba(255,214,130,0)"); sheen.addColorStop(at(front - 8), "rgba(255,220,150,.42)"); sheen.addColorStop(1, "rgba(255,220,150,0)");
    if (!feast.settled) { ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = sheen; ctx.fill(this.outline); ctx.globalCompositeOperation = "source-over"; }
    if (!feast.settled) this.paintGlow(ctx, light);
    if (!feast.settled && k > 1.3) { feast.settled = true; this.stale = true; }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const { x: lx, y: ly, size, seed } of this.lanterns) {
      const shown = clamp01((front - Math.hypot(lx - x, ly - y)) / 60);
      if (!shown || !this.halo) continue;
      const twinkle = time ? 0.72 + 0.28 * Math.sin(time * 2.6 + seed) : 0.9, r = lamp * 0.42 * size;
      ctx.globalAlpha = shown * twinkle * 0.9;
      ctx.drawImage(this.halo, lx - r, ly - r, r * 2, r * 2);
      ctx.fillStyle = "#ffe7a8"; ctx.beginPath(); ctx.arc(lx, ly, 1.1 * size, 0, 7); ctx.fill();
    }
    ctx.restore();
    spots.forEach((spot, index) => { if (!feast.met.has(index) && Math.hypot(spot.lamp[0] - x, spot.lamp[1] - y) <= front) feast.met.set(index, now); });
    return (index) => (time ? Math.exp(-(((front - Math.hypot(spots[index].lamp[0] - x, spots[index].lamp[1] - y)) / 90) ** 2)) : 0);
  }
}
