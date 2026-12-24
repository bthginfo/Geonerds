import { BALLOON } from "./course";

/** Pixels of a flag, small enough to wrap around the envelope quickly. */
export interface Cloth { data: Uint8ClampedArray; w: number; h: number; /** Most common strong colours, for confetti. */ colours: string[]; picture: HTMLCanvasElement }

/** Loads a flag as cloth, 192 by 128 threads at `detail` 1. A few files have no size of their own, which some browsers cannot draw. */
export async function loadCloth(code: string, detail = 1): Promise<Cloth> {
  const CLOTH_W = 192 * detail, CLOTH_H = 128 * detail;
  const response = await fetch(`/flags-true/${code}.svg`);
  if (!response.ok) throw new Error(String(response.status));
  const text = await response.text(), root = /<svg[^>]*>/.exec(text)?.[0] ?? "";
  const sized = /\swidth=/.test(root) ? text : text.replace("<svg", '<svg width="600" height="400"');
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("flag")); image.src = url; });
    const picture = document.createElement("canvas");
    picture.width = CLOTH_W; picture.height = CLOTH_H;
    const ctx = picture.getContext("2d", { willReadFrequently: true })!, iw = image.naturalWidth || 600, ih = image.naturalHeight || 400;
    ctx.fillStyle = "#f6f1e6"; ctx.fillRect(0, 0, CLOTH_W, CLOTH_H);
    // Nepal and the square flags keep their shape on a plain cloth; all others fill it.
    const ratio = iw / ih, whole = ratio < 1.2, scale = whole ? CLOTH_H / ih : 0, w = whole ? iw * scale : CLOTH_W;
    ctx.drawImage(image, (CLOTH_W - w) / 2, 0, w, CLOTH_H);
    if (whole && ratio > 0.95) {
      // A square flag: its own edge colour runs on to both sides.
      const edge = ctx.getImageData(Math.ceil((CLOTH_W - w) / 2) + 1, CLOTH_H >> 1, 1, 1).data;
      ctx.fillStyle = `rgb(${edge[0]} ${edge[1]} ${edge[2]})`; ctx.fillRect(0, 0, (CLOTH_W - w) / 2 + 1, CLOTH_H); ctx.fillRect((CLOTH_W + w) / 2 - 1, 0, CLOTH_W, CLOTH_H);
    }
    const { data } = ctx.getImageData(0, 0, CLOTH_W, CLOTH_H), count = new Map<number, number>();
    for (let i = 0; i < data.length; i += 4 * 37 * detail * detail) { const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4); count.set(k, (count.get(k) ?? 0) + 1); }
    const colours = [...count].sort((a, b) => b[1] - a[1]).filter(([, n]) => n > 12).slice(0, 4).map(([k]) => `#${[8, 4, 0].map((bits) => ((k >> bits) & 15).toString(16).repeat(2)).join("")}`);
    return { data, w: CLOTH_W, h: CLOTH_H, colours: colours.length ? colours : ["#ffffff"], picture };
  } finally { URL.revokeObjectURL(url); }
}

/** Half width of the envelope at v, from the crown (0) to the mouth (1), as a share of its widest place. */
export function girth(v: number) {
  if (v <= 0.43) return Math.sqrt(Math.max(0, 1 - ((0.43 - v) / 0.43) ** 2));
  const s = (v - 0.43) / 0.57;
  return 0.23 + 0.77 * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, s ** 1.12)));
}
/** Height of the envelope and distance from its mouth to the bottom of the basket, in height units. */
export const ENVELOPE = 12.9, RIGGING = BALLOON.tall - ENVELOPE;
const SKIRT = 0.925;

/**
 * The envelope wearing a flag: every pixel looks up its place on the cloth of a round body, so the
 * flag bends with it. `turn` from 0 to 1 rolls the new flag in from behind.
 */
export class Envelope {
  readonly canvas = document.createElement("canvas");
  readonly warm = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private image!: ImageData;
  /** For each pixel: angle on the body, row of the cloth, brightness. */
  private angle!: Float32Array; private row!: Float32Array; private shade!: Float32Array; private alpha!: Float32Array;
  w = 0; h = 0;

  constructor() { this.ctx = this.canvas.getContext("2d")!; }

  /** Pixels per height unit. */
  resize(scale: number) {
    const w = Math.max(8, Math.ceil(BALLOON.half * 2 * scale) + 4), h = Math.max(8, Math.ceil(ENVELOPE * scale) + 4);
    if (w === this.w && h === this.h) return false;
    this.w = this.canvas.width = this.warm.width = w; this.h = this.canvas.height = this.warm.height = h;
    this.image = this.ctx.createImageData(w, h);
    this.angle = new Float32Array(w * h); this.row = new Float32Array(w * h); this.shade = new Float32Array(w * h); this.alpha = new Float32Array(w * h);
    const half = BALLOON.half * scale, tall = ENVELOPE * scale;
    for (let y = 0; y < h; y++) {
      const v = (y - 1.5) / tall, wide = v < 0 || v > 1 ? 0 : girth(v) * half;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, dx = x + 0.5 - w / 2, edge = Math.min(1, Math.max(0, wide - Math.abs(dx) + 0.5)) * Math.min(1, Math.max(0, (v < 0.02 ? v * tall + 0.6 : 1)));
        this.alpha[i] = v < 0 || v > 1 ? 0 : edge;
        if (!edge) continue;
        const u = Math.max(-1, Math.min(1, dx / Math.max(1, wide))), a = Math.asin(u);
        this.angle[i] = a / Math.PI + 0.5;
        this.row[i] = Math.min(0.999, v / SKIRT);
        // Light from the upper left, a dark rim on the right, and the seams between the gores.
        const gore = (a / (Math.PI / 9) + 40.5) % 1, seam = Math.min(gore, 1 - gore), round = Math.cos(a - 0.5) * 0.5 + 0.5, height = 1 - v;
        let light = 0.74 + 0.3 * round + 0.1 * height - 0.16 * Math.max(0, u) ** 3;
        light *= 0.965 + 0.07 * Math.sin(gore * Math.PI);
        if (seam < 0.045 * (1 + 0.6 * Math.abs(u))) light *= 0.86;
        if (v > 0.8) light *= 1 - (v - 0.8) * 0.75;
        this.shade[i] = v > SKIRT ? -light : light;
      }
    }
    const warm = this.warm.getContext("2d")!, glow = warm.createRadialGradient(w / 2, h * 0.9, 1, w / 2, h * 0.72, h * 0.78);
    glow.addColorStop(0, "rgba(255,238,170,.95)"); glow.addColorStop(0.35, "rgba(255,190,92,.62)"); glow.addColorStop(1, "rgba(255,140,60,0)");
    warm.fillStyle = glow; warm.fillRect(0, 0, w, h);
    return true;
  }

  dress(from: Cloth, to: Cloth | null = null, turn = 0) {
    const { w, h, angle, row, shade, alpha } = this, out = this.image.data, shift = turn;
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      if (!alpha[i]) { out[p + 3] = 0; continue; }
      let r = 238, g = 226, b = 204, light = shade[i];
      if (light < 0) { light = -light; r = 120; g = 82; b = 66; }
      else {
        let u = angle[i] + shift, cloth = from;
        if (u >= 1 && to) { u -= 1; cloth = to; }
        const q = ((row[i] * cloth.h) | 0) * cloth.w + Math.min(cloth.w - 1, (Math.min(0.999, u) * cloth.w) | 0);
        r = cloth.data[q * 4]; g = cloth.data[q * 4 + 1]; b = cloth.data[q * 4 + 2];
        // Pure white and black would lose their folds.
        r = r * 0.95 + 8; g = g * 0.95 + 8; b = b * 0.95 + 8;
      }
      out[p] = r * light; out[p + 1] = g * light; out[p + 2] = b * light; out[p + 3] = alpha[i] * 255;
    }
    this.ctx.putImageData(this.image, 0, 0);
    // Load tapes and the crown ring.
    const ctx = this.ctx, scale = (h - 4) / ENVELOPE;
    ctx.globalCompositeOperation = "source-atop";
    ctx.strokeStyle = "rgba(30,24,50,.2)"; ctx.lineWidth = Math.max(0.7, scale * 0.09);
    for (const v of [0.2, SKIRT]) { const half = girth(v) * BALLOON.half * scale; ctx.beginPath(); ctx.ellipse(w / 2, 1.5 + v * ENVELOPE * scale - half * 0.1, half, half * 0.13, 0, 0, Math.PI); ctx.stroke(); }
    const shine = ctx.createRadialGradient(w * 0.33, h * 0.24, 0, w * 0.33, h * 0.24, w * 0.34);
    shine.addColorStop(0, "rgba(255,255,255,.34)"); shine.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = shine; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    const warm = this.warm.getContext("2d")!;
    warm.globalCompositeOperation = "destination-in"; warm.drawImage(this.canvas, 0, 0); warm.globalCompositeOperation = "source-over";
  }
}

export interface Pose {
  x: number; y: number;
  /** Pixels per height unit. */
  scale: number;
  /** Swing of the basket in radians. */
  swing: number;
  heat: number; burning: boolean; night: number; now: number;
  tint: readonly [number, number, number];
  /** Squash of the envelope in the moment of a hit or a lift. */
  squash?: number;
}

/** Balloon with its basket; x, y is the bottom of the basket. */
export function drawBalloon(ctx: CanvasRenderingContext2D, envelope: Envelope, pose: Pose) {
  const { x, y, scale: s, swing, heat, night, now, tint, squash = 0 } = pose, mouth = -RIGGING * s, wide = girth(1) * BALLOON.half * s;
  const c = (r: number, g: number, b: number) => `rgb(${Math.min(255, r * tint[0]) | 0} ${Math.min(255, g * tint[1]) | 0} ${Math.min(255, b * tint[2]) | 0})`;
  ctx.save();
  ctx.translate(x, y - BALLOON.tall * s * 0.7);
  ctx.rotate(swing * 0.35);
  ctx.translate(0, BALLOON.tall * s * 0.7);
  if (heat > 0.05) {
    const glow = ctx.createRadialGradient(0, mouth - s * 4.5, s, 0, mouth - s * 5, s * 15), power = heat * (0.12 + night * 0.34);
    glow.addColorStop(0, `rgba(255,204,120,${power})`); glow.addColorStop(1, "rgba(255,170,80,0)");
    ctx.fillStyle = glow; ctx.fillRect(-s * 15, mouth - s * 20, s * 30, s * 30);
  }
  ctx.save();
  ctx.translate(0, mouth); ctx.scale(1 + squash * 0.09, 1 - squash * 0.07);
  const w = envelope.w / (envelope.h - 4) * ENVELOPE * s, h = (envelope.h / (envelope.h - 4)) * ENVELOPE * s;
  ctx.drawImage(envelope.canvas, -w / 2, -h + (2.5 / (envelope.h - 4)) * ENVELOPE * s, w, h);
  if (tint[0] < 0.98 || tint[2] < 0.98) {
    // Dusk and night lie on the cloth too, but the flag stays readable.
    ctx.globalAlpha = Math.min(0.32, (1 - Math.min(tint[0], tint[1], tint[2])) * 0.42);
    ctx.drawImage(dusk(envelope), -w / 2, -h + (2.5 / (envelope.h - 4)) * ENVELOPE * s, w, h);
    ctx.globalAlpha = 1;
  }
  if (heat > 0.03) { ctx.globalAlpha = heat * (0.34 + night * 0.5); ctx.globalCompositeOperation = "screen"; ctx.drawImage(envelope.warm, -w / 2, -h + (2.5 / (envelope.h - 4)) * ENVELOPE * s, w, h); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; }
  ctx.restore();

  // The basket hangs from the mouth and swings about it.
  ctx.translate(0, mouth); ctx.rotate(swing); ctx.translate(0, -mouth);
  const bw = 2.05 * s, bh = 2.15 * s, rim = -bh;
  ctx.strokeStyle = c(92, 70, 60); ctx.lineWidth = Math.max(0.8, s * 0.11);
  ctx.beginPath();
  for (const f of [-1, -0.4, 0.4, 1]) { ctx.moveTo(f * wide * 0.92, mouth - s * 0.22); ctx.lineTo(f * bw * 0.93, rim); }
  ctx.stroke();
  if (heat > 0.02) {
    const flicker = 0.82 + 0.18 * Math.sin(now * 47) + 0.1 * Math.sin(now * 83), tall = (1.3 + 2.4 * heat) * flicker * s, base = rim - 1.15 * s;
    const flame = (width: number, height: number, colour: string) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(-width, base); ctx.quadraticCurveTo(-width * 1.25, base - height * 0.45, 0, base - height); ctx.quadraticCurveTo(width * 1.25, base - height * 0.45, width, base); ctx.quadraticCurveTo(0, base + width * 0.6, -width, base); ctx.fill(); };
    flame(0.62 * s, tall, "rgba(255,150,52,.95)"); flame(0.42 * s, tall * 0.72, "#ffd65c"); flame(0.22 * s, tall * 0.42, "#fff7dc");
  }
  ctx.fillStyle = c(120, 124, 136); ctx.fillRect(-0.5 * s, rim - 1.2 * s, s, 0.42 * s);
  // Two travellers looking over the edge.
  ctx.fillStyle = c(74, 92, 132); ctx.fillRect(-1.25 * s, rim - 0.45 * s, 0.95 * s, 0.7 * s);
  ctx.fillStyle = c(200, 82, 70); ctx.fillRect(0.35 * s, rim - 0.35 * s, 0.85 * s, 0.6 * s);
  ctx.fillStyle = c(244, 205, 170);
  ctx.beginPath(); ctx.arc(-0.78 * s, rim - 0.78 * s, 0.42 * s, 0, 7); ctx.fill();
  ctx.fillStyle = c(168, 112, 78);
  ctx.beginPath(); ctx.arc(0.78 * s, rim - 0.64 * s, 0.38 * s, 0, 7); ctx.fill();
  ctx.fillStyle = c(214, 158, 62); ctx.beginPath(); ctx.ellipse(-0.78 * s, rim - 0.96 * s, 0.62 * s, 0.13 * s, 0, 0, 7); ctx.fill(); ctx.fillRect(-1.1 * s, rim - 1.32 * s, 0.64 * s, 0.36 * s);
  ctx.fillStyle = c(58, 42, 46); ctx.beginPath(); ctx.arc(0.78 * s, rim - 0.72 * s, 0.4 * s, Math.PI, 2 * Math.PI); ctx.fill();
  // Woven basket, sand bags at its sides.
  ctx.fillStyle = c(181, 126, 74);
  ctx.beginPath(); ctx.moveTo(-bw, rim); ctx.lineTo(bw, rim); ctx.lineTo(bw * 0.84, -0.25 * s); ctx.quadraticCurveTo(bw * 0.8, 0, bw * 0.62, 0); ctx.lineTo(-bw * 0.62, 0); ctx.quadraticCurveTo(-bw * 0.8, 0, -bw * 0.84, -0.25 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(40,24,30,.17)"; ctx.beginPath(); ctx.moveTo(bw * 0.28, rim); ctx.lineTo(bw, rim); ctx.lineTo(bw * 0.84, -0.25 * s); ctx.quadraticCurveTo(bw * 0.8, 0, bw * 0.62, 0); ctx.lineTo(bw * 0.2, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(70,40,30,.32)"; ctx.lineWidth = Math.max(0.6, s * 0.08); ctx.beginPath();
  for (const f of [0.3, 0.55, 0.8]) { ctx.moveTo(-bw * (1 - 0.16 * f), rim + bh * f); ctx.lineTo(bw * (1 - 0.16 * f), rim + bh * f); }
  for (const f of [-0.6, -0.2, 0.2, 0.6]) { ctx.moveTo(f * bw, rim); ctx.lineTo(f * bw * 0.86, 0); }
  ctx.stroke();
  ctx.fillStyle = c(120, 74, 52); ctx.fillRect(-bw * 1.05, rim - 0.12 * s, bw * 2.1, 0.36 * s);
  ctx.restore();
}

const shadows = new WeakMap<Envelope, HTMLCanvasElement>();
/** The outline of the envelope in the blue of the night. */
function dusk(envelope: Envelope) {
  let canvas = shadows.get(envelope);
  if (!canvas || canvas.width !== envelope.w || canvas.height !== envelope.h) {
    canvas = document.createElement("canvas"); canvas.width = envelope.w; canvas.height = envelope.h;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(envelope.canvas, 0, 0); ctx.globalCompositeOperation = "source-in"; ctx.fillStyle = "#1b2354"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    shadows.set(envelope, canvas);
  }
  return canvas;
}
