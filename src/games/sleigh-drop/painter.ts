import { clamp, cross, damp, toVec3, wrapLng, type LatLng } from "@/components/globe/math";
import { COURIER_CITIES } from "@/games/sky-courier/cities";
import { createSeededRandom } from "@/lib/random";
import { FALL_SECONDS, type SleighSim } from "./sim";
import { SLEIGH_HEIGHT, SLEIGH_URL, SLEIGH_WIDTH } from "./sleigh-art";
import type { World } from "./world";

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }
interface Gift { at: LatLng; good: boolean; age: number }

const GOLD = ["#ffe9a8", "#ffd35c", "#ffb84d", "#ffffff"];
const RIBBONS = [["#e11d48", "#fde68a"], ["#059669", "#fef3c7"], ["#2563eb", "#fecdd3"], ["#d97706", "#fff7ed"]];
/** The sleigh floats this many pixels above the spot where a gift will land. */
const HOVER = 74;

/** Draws the snowy globe with plain canvas calls: about 180 rings in two paths, so phones keep up. */
export class SleighPainter {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image = new Image();
  private readonly lights = COURIER_CITIES.map((c, i) => ({ v: toVec3(c.lat, c.lng), phase: i * 1.7 }));
  private readonly stars: { x: number; y: number; r: number; phase: number }[] = [];
  private readonly flakes: { x: number; y: number; r: number; v: number; sway: number }[] = [];
  private sparks: Spark[] = [];
  private gifts: Gift[] = [];
  private width = 1;
  private height = 1;
  private ratio = 1;
  private cx = 0;
  private cy = 0;
  private r = 1;
  private tilt = 0;
  private insets = { top: 0, bottom: 0 };
  private sky: CanvasGradient | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly world: World, private readonly reduced: boolean) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.image.src = SLEIGH_URL;
    const random = createSeededRandom("sleigh-sky");
    for (let i = 0; i < 90; i++) this.stars.push({ x: random(), y: random(), r: 0.5 + random() * 1.2, phase: random() * 6 });
    for (let i = 0; i < 46; i++) this.flakes.push({ x: random(), y: random(), r: 0.8 + random() * 2, v: 0.03 + random() * 0.06, sway: random() * 6 });
  }

  resize(insets = this.insets) {
    this.insets = insets;
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
    const free = this.height - insets.top - insets.bottom;
    this.r = clamp(Math.min(this.width * 0.98, free * 0.78), 170, 560);
    // More room ahead of the sleigh, which flies to the left.
    this.cx = this.width * (this.width < 700 ? 0.64 : 0.56);
    this.cy = insets.top + HOVER + 40 + Math.max(0, free - HOVER - 40) * 0.42;
    const sky = this.ctx.createLinearGradient(0, 0, 0, this.height);
    sky.addColorStop(0, "#050a1f"); sky.addColorStop(0.6, "#0d1b44"); sky.addColorStop(1, "#1a2a5e");
    this.sky = sky;
  }

  /** Remembers where a gift came down: wrapped present or a small puff. */
  land(at: LatLng, good: boolean) {
    this.gifts.push({ at, good, age: 0 });
    if (this.gifts.length > 14) this.gifts.shift();
    if (good && !this.reduced) this.burst(this.cx, this.cy, 34);
  }

  private burst(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, speed = 40 + Math.random() * 170;
      this.sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, life: 0, max: 0.6 + Math.random() * 0.6, size: 1.2 + Math.random() * 2.2, color: GOLD[i % GOLD.length] });
    }
  }

  draw(sim: SleighSim, dt: number, highlight: string | null, borders: boolean) {
    const { ctx, cx, cy, r } = this, time = sim.elapsed;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.fillStyle = this.sky ?? "#0d1b44";
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = "#dbe7ff";
    for (const star of this.stars) {
      ctx.globalAlpha = this.reduced ? 0.6 : 0.45 + 0.4 * Math.sin(time * 1.4 + star.phase);
      ctx.fillRect(star.x * this.width, star.y * this.height * 0.75, star.r, star.r);
    }
    ctx.globalAlpha = 1;

    // Rows of the rotation that puts the sleigh's ground point in the middle, north up.
    const f = toVec3(sim.lat, sim.lng), e = toVec3(0, wrapLng(sim.lng + 90)), n = cross(f, e);
    const project = (v: ArrayLike<number>, at = 0) => ({ x: cx + (v[at] * e[0] + v[at + 1] * e[1] + v[at + 2] * e[2]) * r, y: cy - (v[at] * n[0] + v[at + 1] * n[1] + v[at + 2] * n[2]) * r, z: v[at] * f[0] + v[at + 1] * f[1] + v[at + 2] * f[2] });

    // Halo and sea.
    const halo = ctx.createRadialGradient(cx, cy, r * 0.97, cx, cy, r * 1.16);
    halo.addColorStop(0, "rgba(140,190,255,.55)"); halo.addColorStop(1, "rgba(120,170,255,0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.16, 0, 7); ctx.fill();
    const sea = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r);
    sea.addColorStop(0, "#2c5a9c"); sea.addColorStop(0.65, "#1b3f7c"); sea.addColorStop(1, "#0f2553");
    ctx.fillStyle = sea;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();

    const trace = (ring: World["rings"][number]) => {
      const { vectors } = ring, count = vectors.length / 3;
      let seen = false;
      const xs: number[] = [];
      for (let i = 0; i < count; i++) {
        const k = i * 3, a = vectors[k], b = vectors[k + 1], c = vectors[k + 2];
        let x = a * e[0] + b * e[1] + c * e[2], y = a * n[0] + b * n[1] + c * n[2];
        // Points behind the horizon slide onto the rim, which closes the visible part of the shape.
        if (a * f[0] + b * f[1] + c * f[2] < 0) { const l = Math.hypot(x, y) || 1; x /= l; y /= l; } else seen = true;
        xs.push(cx + x * r, cy - y * r);
      }
      if (!seen) return;
      ctx.moveTo(xs[0], xs[1]);
      for (let i = 2; i < xs.length; i += 2) ctx.lineTo(xs[i], xs[i + 1]);
      ctx.closePath();
    };
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
    ctx.beginPath();
    for (const ring of this.world.rings) trace(ring);
    // A blue lower edge gives the snow some thickness.
    ctx.save(); ctx.translate(0, Math.max(2, r * 0.008)); ctx.fillStyle = "#7f9fce"; ctx.fill(); ctx.restore();
    const snow = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.35, r * 0.1, cx, cy, r);
    snow.addColorStop(0, "#ffffff"); snow.addColorStop(0.7, "#e3ecfa"); snow.addColorStop(1, "#a9c0e4");
    ctx.fillStyle = snow; ctx.fill();
    ctx.lineJoin = "round";
    if (borders) { ctx.strokeStyle = "rgba(70,105,165,.65)"; ctx.lineWidth = 1; ctx.stroke(); }
    if (highlight) {
      ctx.beginPath();
      for (const ring of this.world.rings) if (ring.owner === highlight) trace(ring);
      ctx.fillStyle = "rgba(255,196,64,.5)"; ctx.fill();
      ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2; ctx.stroke();
    }
    // Lit windows in the big cities.
    for (const light of this.lights) {
      const p = project(light.v);
      if (p.z < 0.12) continue;
      const glow = this.reduced ? 1 : 0.8 + 0.2 * Math.sin(time * 3 + light.phase);
      ctx.fillStyle = `rgba(255,170,40,${0.3 * glow})`; ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, 7); ctx.fill();
      ctx.fillStyle = "#ff9d1f"; ctx.beginPath(); ctx.arc(p.x, p.y, 1.5, 0, 7); ctx.fill();
    }
    const shade = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.45, cx, cy, r);
    shade.addColorStop(0, "rgba(10,20,60,0)"); shade.addColorStop(1, "rgba(10,20,60,.6)");
    ctx.fillStyle = shade; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    this.gifts.forEach((gift, i) => {
      gift.age += dt;
      const p = project(toVec3(gift.at.lat, gift.at.lng));
      if (p.z > 0.1) this.gift(p.x, p.y, 11 * Math.min(1, 0.5 + gift.age * 3), i, gift.good ? 1 : 0.45);
    });

    // Aim ring on the ground, exactly below the sleigh.
    const ready = !sim.parcel && !sim.over;
    ctx.strokeStyle = ready ? "#e11d48" : "rgba(225,29,72,.4)";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(cx, cy, 15, 15, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 7); ctx.fill();

    if (sim.parcel) {
      const { age, from } = sim.parcel, t = Math.min(1, age / FALL_SECONDS), ground = project(toVec3(from.lat, from.lng));
      const x = cx + (ground.x - cx) * t, y = cy - HOVER + (ground.y - cy + HOVER) * t * t;
      ctx.fillStyle = "rgba(15,30,80,.35)"; ctx.beginPath(); ctx.ellipse(ground.x, ground.y, 5 + 6 * t, 3 + 3 * t, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(x, y); if (!this.reduced) ctx.rotate(Math.sin(age * 9) * 0.3);
      this.gift(0, 0, 13, sim.parcel.wish, 1); ctx.restore();
    }
    this.sleigh(sim, dt, time);

    this.sparks = this.sparks.filter((s) => (s.life += dt) < s.max);
    for (const s of this.sparks) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 90 * dt; s.vx *= 1 - dt;
      ctx.globalAlpha = 1 - s.life / s.max; ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 0.75; ctx.fillStyle = "#fff";
    for (const flake of this.flakes) {
      if (!this.reduced) { flake.y += flake.v * dt * 1.6; flake.x += dt * 0.05; if (flake.y > 1) flake.y = 0; if (flake.x > 1) flake.x = 0; }
      ctx.beginPath(); ctx.arc((flake.x + (this.reduced ? 0 : Math.sin(time + flake.sway) * 0.012)) * this.width, flake.y * this.height, flake.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private sleigh(sim: SleighSim, dt: number, time: number) {
    const { ctx, cx, cy } = this;
    const width = clamp(this.width * 0.4, 150, 210), height = (width * SLEIGH_HEIGHT) / SLEIGH_WIDTH;
    this.tilt = damp(this.tilt, clamp((sim.aim - sim.lat) * 0.016, -0.3, 0.3), 8, dt);
    const y = cy - HOVER + (this.reduced ? 0 : Math.sin(time * 2.6) * 4);
    if (!this.reduced && !sim.over) for (let i = 0; i < 2; i++) this.sparks.push({ x: cx + width * 0.4, y: y + (Math.random() - 0.5) * 16, vx: 60 + Math.random() * 110, vy: (Math.random() - 0.4) * 26 - 40, life: 0, max: 0.5 + Math.random() * 0.7, size: 0.7 + Math.random() * 1.6, color: GOLD[Math.floor(Math.random() * 4)] });
    if (!this.image.complete || !this.image.naturalWidth) return;
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(this.tilt);
    // The sack, not the reindeer, sits above the aim ring.
    ctx.drawImage(this.image, -width * 0.72, -height * 0.7, width, height);
    ctx.restore();
  }

  private gift(x: number, y: number, size: number, index: number, alpha: number) {
    const { ctx } = this, [paper, ribbon] = RIBBONS[index % RIBBONS.length], s = size;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
    ctx.fillStyle = paper; ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = ribbon; ctx.fillRect(-s * 0.1, -s / 2, s * 0.2, s); ctx.fillRect(-s / 2, -s * 0.1, s, s * 0.2);
    ctx.strokeStyle = ribbon; ctx.lineWidth = Math.max(1.2, s * 0.13);
    ctx.beginPath(); ctx.ellipse(-s * 0.2, -s * 0.62, s * 0.2, s * 0.13, 0.5, 0, 7); ctx.ellipse(s * 0.2, -s * 0.62, s * 0.2, s * 0.13, -0.5, 0, 7); ctx.stroke();
    ctx.restore();
  }
}
