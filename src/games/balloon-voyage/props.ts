import { css, hex, mix, type Rgb } from "./light";
import type { RoutePlace } from "./route-data";
import { drawArt } from "./sprites";

/** Small drawings that need no knowledge of the scene: stars, postcards, storms, hoops. */
type Ctx = CanvasRenderingContext2D;

export const PAPER = "#fbf5e9", INK = "#22264a", GOOD = "#1f9d6b", BAD = "#d6453d", GOLD = "#ffc94d";

const POINTS = Array.from({ length: 10 }, (_, k) => { const a = (k * Math.PI) / 5 - Math.PI / 2, d = k % 2 ? 0.47 : 1; return [Math.cos(a) * d, Math.sin(a) * d] as const; });
export function drawStar(ctx: Ctx, x: number, y: number, r: number, turn: number, night: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  if (night > 0.3) { ctx.fillStyle = `rgba(255,214,110,${night * 0.2})`; ctx.beginPath(); ctx.arc(0, 0, r * 1.75, 0, 7); ctx.fill(); }
  const shape = (dx: number, dy: number) => { ctx.beginPath(); for (const [px, py] of POINTS) ctx.lineTo(px * r + dx, py * r + dy); ctx.closePath(); ctx.fill(); };
  ctx.fillStyle = "rgba(60,34,20,.28)"; shape(0.8, 1.9);
  ctx.fillStyle = "#ffcf52"; shape(0, 0);
  ctx.fillStyle = "#e79a28"; ctx.beginPath();
  for (let k = 0; k < 5; k++) { const a = POINTS[k * 2], b = POINTS[k * 2 + 1]; ctx.moveTo(0, 0); ctx.lineTo(a[0] * r, a[1] * r); ctx.lineTo(b[0] * r, b[1] * r); ctx.closePath(); }
  ctx.fill(); ctx.restore();
}

/** A postcard with the sight itself or a view that fits the kind of place: peak, city, sight, nature, water, desert. */
export function drawPostcard(ctx: Ctx, { kind, art }: Pick<RoutePlace, "kind" | "art">, x: number, y: number, u: number, turn: number) {
  const w = u * 9.4, h = u * 6.6, m = u * 0.55, iw = w - 2 * m, ih = h - 2 * m;
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  ctx.fillStyle = "rgba(24,20,52,.3)"; ctx.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
  ctx.fillStyle = "#fffaf0"; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(-w / 2 + m, -h / 2 + m, iw, ih); ctx.clip(); ctx.translate(-w / 2 + m, h / 2 - m); ctx.scale(iw / 10, ih / 7);
  const fill = (colour: string, ...p: number[]) => { ctx.fillStyle = colour; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], -p[i + 1]); ctx.closePath(); ctx.fill(); };
  const disc = (px: number, py: number, r: number, colour = "#ffd980") => { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(px, -py, r, 0, 7); ctx.fill(); };
  fill(kind === "d" ? "#ffd9a0" : kind === "c" ? "#ffcf9e" : "#a9dcec", 0, 0, 0, 7, 10, 7, 10, 0);
  if (art === "falls") {
    fill("#6fa86c", 0, 0, 0, 4.6, 2.4, 4.9, 7.8, 4.7, 10, 5.1, 10, 0); fill("#4c7f58", 0, 0, 0, 3.6, 2, 4.3, 2.6, 0); fill("#4c7f58", 10, 0, 10, 4, 8.2, 4.4, 7.4, 0); fill("#5b6f86", 2, 4.7, 8.2, 4.6, 7.6, 0.8, 2.5, 0.8);
    fill("#f4fbff", 2.6, 4.75, 4.6, 4.7, 4.9, 0.9, 2.9, 0.9); fill("#e2f3fa", 5.2, 4.7, 7.6, 4.62, 7.2, 0.9, 5.4, 0.9); fill("#9ed4e6", 3.3, 4.6, 3.6, 4.6, 3.8, 1, 3.5, 1); fill("#9ed4e6", 6.2, 4.6, 6.5, 4.6, 6.4, 1, 6.1, 1);
    fill("#4aa3c2", 0, 0, 0, 0.9, 10, 0.9, 10, 0); for (const [px, r] of [[2.6, 0.7], [3.8, 0.9], [5.2, 0.8], [6.6, 0.95], [7.6, 0.6]]) disc(px, 1, r, "rgba(255,255,255,.75)");
  }
  else if (art) { disc(8, 5.2, 1); fill("#8fb27c", 0, 0, 0, 1, 10, 1, 10, 0); drawArt(ctx, art, 5, -0.8, 8.4, 5.7); }
  else if (kind === "p") { disc(8, 5.4, 1); fill("#7f8fb0", 0, 0, 3.6, 5.6, 7.4, 0); fill("#fff", 2.6, 4, 3.6, 5.6, 4.7, 4, 3.8, 4.3, 3.3, 3.7); fill("#5d6c92", 4, 0, 7.2, 4.2, 10, 0.6, 10, 0); }
  else if (kind === "w") { disc(7.6, 5.2, 1); fill("#4aa3c2", 0, 0, 0, 3.2, 10, 3.2, 10, 0); fill("#2f7fa6", 0, 0, 0, 1.8, 2.5, 2.3, 5, 1.7, 7.5, 2.3, 10, 1.8, 10, 0); fill("#fff", 3, 3, 4.3, 5.8, 4.3, 3); fill("#b5473c", 2.6, 2.9, 5.4, 2.9, 5, 2.2, 3, 2.2); }
  else if (kind === "d") { disc(7.4, 5, 1.2, "#fff0c4"); fill("#e2aa60", 0, 0, 0, 2, 4, 3.8, 10, 1.4, 10, 0); fill("#c98a48", 4, 3.8, 10, 1.4, 10, 0, 3, 0); }
  else if (kind === "n") { disc(2, 5.4, 0.9); fill("#5f9d63", 0, 0, 0, 2, 5, 3.2, 10, 1.8, 10, 0); disc(6.6, 4, 1.8, "#3f7d4f"); disc(7.7, 3.2, 1.4, "#569660"); fill("#6a4a38", 6.6, 0.8, 7.1, 0.8, 7, 3.4, 6.7, 3.4); }
  else if (kind === "c") { fill("#7b6f97", 0, 0, 0, 2.6, 1.6, 2.6, 1.6, 4.6, 3, 4.6, 3, 3, 4, 3, 4, 6, 5.4, 6, 5.4, 3.4, 6.8, 3.4, 6.8, 5, 8.2, 5, 8.2, 2.4, 10, 2.4, 10, 0); fill("#544a72", 0, 0, 0, 1.4, 2.6, 1.4, 2.6, 2.6, 6, 2.6, 6, 1.6, 10, 1.6, 10, 0); }
  else { disc(8.2, 5.6, 0.9); fill("#8fb27c", 0, 0, 0, 1, 10, 1, 10, 0); fill("#f1e2c2", 2, 1, 2, 3.9, 8, 3.9, 8, 1); fill("#c99a68", 1.6, 3.9, 5, 5.9, 8.4, 3.9); for (const [a, b] of [[2.8, 3.5], [4.6, 5.4], [6.5, 7.2]]) fill("#9d7c5b", a, 1, a, 3.6, b, 3.6, b, 1); }
  ctx.restore();
  ctx.fillStyle = "#d6584a"; ctx.fillRect(w / 2 - m - u * 1.35, -h / 2 + m * 0.7, u * 1.25, u * 1.5); ctx.fillStyle = "#fff4e0"; ctx.fillRect(w / 2 - m - u * 1.1, -h / 2 + m * 0.7 + u * 0.3, u * 0.75, u * 0.9);
  ctx.restore();
}

const LUMPS = [[-0.56, 0.2, 0.46], [-0.16, -0.26, 0.62], [0.36, -0.08, 0.54], [0.68, 0.28, 0.36], [0.08, 0.3, 0.62], [-0.3, 0.34, 0.5]] as const;
/** A thunder cloud, dark on every sky, with a bolt that lights it up now and then. */
export function drawStorm(ctx: Ctx, x: number, y: number, rx: number, ry: number, beat: number, night: number, calm: boolean) {
  const strike = beat < 0.1 || (beat > 0.16 && beat < 0.22), paleNight: Rgb = [150, 156, 210];
  const lump = (colour: Rgb, dy: number, k: number) => {
    ctx.fillStyle = css(mix(colour, paleNight, night * 0.22)); ctx.beginPath();
    for (const [ax, ay, r] of LUMPS) { const cx = x + ax * rx, cy = y + (ay + dy) * ry, w = r * rx * 0.72 * k; ctx.moveTo(cx + w, cy); ctx.ellipse(cx, cy, w, r * ry * 1.16 * k, 0, 0, 7); }
    ctx.fill();
  };
  if (strike && !calm) {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); glow.addColorStop(0, "rgba(255,240,170,.55)"); glow.addColorStop(0.5, "rgba(255,240,170,.2)"); glow.addColorStop(1, "rgba(255,240,170,0)");
    ctx.save(); ctx.translate(x, y + ry * 0.7); ctx.scale(rx * 1.8, ry * 2.6); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
  }
  const h = ry * 1.5, bw = ry * 0.44, bx = x + rx * 0.06, by = y + ry * 0.42;
  ctx.beginPath(); ctx.moveTo(bx - bw * 0.2, by); ctx.lineTo(bx + bw * 0.7, by); ctx.lineTo(bx + bw * 0.1, by + h * 0.42); ctx.lineTo(bx + bw * 0.62, by + h * 0.42); ctx.lineTo(bx - bw * 0.5, by + h); ctx.lineTo(bx - bw * 0.08, by + h * 0.55); ctx.lineTo(bx - bw * 0.62, by + h * 0.55); ctx.closePath();
  ctx.fillStyle = strike ? "#fff3b0" : "#f6bd3f"; ctx.fill(); ctx.strokeStyle = "rgba(60,36,30,.35)"; ctx.lineWidth = 1; ctx.stroke();
  lump([34, 32, 70], 0.1, 1.05); lump(strike ? [108, 106, 164] : [76, 76, 124], -0.02, 0.98); lump(strike ? [150, 148, 206] : [104, 106, 158], -0.16, 0.74);
}

const darker = (colour: string) => css(mix(hex(colour), [20, 18, 50], 0.3));
/** One half of a hoop: 0 the far side behind the balloon, 1 the near side in front of it. */
export function drawHoop(ctx: Ctx, x: number, y: number, rx: number, ry: number, half: 0 | 1, wide: number, colour = "") {
  const from = half ? Math.PI / 2 : -Math.PI / 2, to = from + Math.PI;
  const line = (style: string, width: number, dx = 0) => { ctx.strokeStyle = style; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(x + dx, y, rx, ry, 0, from, to); ctx.stroke(); };
  ctx.lineCap = "butt";
  line("rgba(24,20,52,.26)", wide * 1.5, 1.2);
  line(half ? colour || "#fffaf0" : colour ? darker(colour) : "#ddcfb4", wide);
  if (!colour) { ctx.setLineDash([wide * 2, wide * 2]); line(half ? "#e8743b" : "#b95a30", wide); ctx.setLineDash([]); }
  if (half) line("rgba(255,255,255,.5)", wide * 0.22, -wide * 0.24);
}
