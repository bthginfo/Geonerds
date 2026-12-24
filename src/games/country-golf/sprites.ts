/**
 * Everything that stands or lies on a course: cup, flag, ball, aiming line.
 * All sizes in screen pixels; `s` is how large things that must stay readable
 * are drawn. Light comes from the upper left.
 */
type Ctx = CanvasRenderingContext2D;

const DARK = "rgba(9,40,44,";

export function circle(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

/** The green around the cup and the cup itself. */
export function drawCup(c: Ctx, x: number, y: number, r: number, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  circle(c, x, y, r * 2.5);
  c.fillStyle = "rgba(196,240,150,.42)";
  c.fill();
  c.lineWidth = Math.max(1, r * 0.13);
  c.strokeStyle = "rgba(255,255,255,.5)";
  c.stroke();
  const hole = c.createLinearGradient(x, y - r, x, y + r);
  hole.addColorStop(0, "#0b221f");
  hole.addColorStop(0.55, "#17403a");
  hole.addColorStop(1, "#3d7567");
  circle(c, x, y, r);
  c.fillStyle = hole;
  c.fill();
  c.lineWidth = Math.max(1.2, r * 0.17);
  c.strokeStyle = "#ffffff";
  c.stroke();
  c.restore();
}

/** Flags are drawn slice by slice so that they can wave; this is the picture they are cut from. */
export interface FlagArt { canvas: HTMLCanvasElement; aspect: number; colours: string[] }

export function flagArt(image: HTMLImageElement): FlagArt {
  const natural = image.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1.5, aspect = Math.max(0.8, Math.min(2.2, natural));
  const canvas = document.createElement("canvas");
  canvas.height = 96;
  canvas.width = Math.round(96 * aspect);
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  const colours: string[] = [], { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 60; i++) {
    const p = (Math.floor(((i * 37) % 60) / 60 * canvas.height) * canvas.width + Math.floor(((i * 23 + 7) % 60) / 60 * canvas.width)) * 4;
    if (data[p + 3] > 200) colours.push(`rgb(${data[p]},${data[p + 1]},${data[p + 2]})`);
  }
  return { canvas, aspect, colours: colours.length ? colours : ["#ffffff", "#f4c95d"] };
}

/** A pole with the country's flag. `up` from 0 to 1 raises it, `time` in seconds moves the cloth. */
export function drawFlag(c: Ctx, x: number, y: number, s: number, art: FlagArt | null, time: number, up = 1, alpha = 1, shadow = true) {
  const pole = 34 * s, height = 15.5 * s * Math.min(1, Math.sqrt(1.5 / (art?.aspect ?? 1.5))) , width = height * (art?.aspect ?? 1.5), slices = Math.max(10, Math.round(width / 2));
  const lift = 1 - (1 - up) ** 3, top = y - pole, clothTop = top + 1.5 * s + (1 - lift) * (pole - height - 5 * s);
  c.save();
  c.globalAlpha = alpha;
  if (shadow) {
    // On the ground, to the lower right.
    c.strokeStyle = `${DARK}.24)`;
    c.lineWidth = 2 * s;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + pole * 0.5, y + pole * 0.3);
    c.stroke();
    c.fillStyle = `${DARK}.2)`;
    const back = 1 - (clothTop - top) / pole, bx = x + pole * 0.5 * back, by = y + pole * 0.3 * back, low = (height / pole) * 0.94;
    c.beginPath();
    c.moveTo(bx, by);
    c.lineTo(bx + width * 0.84, by + width * 0.12);
    c.lineTo(bx + width * 0.84 - pole * 0.5 * low, by + width * 0.12 - pole * 0.3 * low);
    c.lineTo(bx - pole * 0.5 * low, by - pole * 0.3 * low);
    c.fill();
  }

  const metal = c.createLinearGradient(x - 1.2 * s, 0, x + 1.2 * s, 0);
  metal.addColorStop(0, "#ffffff");
  metal.addColorStop(1, "#b9c6ca");
  c.fillStyle = metal;
  c.beginPath();
  c.roundRect(x - 1.1 * s, top, 2.2 * s, pole, 1.1 * s);
  c.fill();
  circle(c, x, top - 0.6 * s, 1.9 * s);
  c.fillStyle = "#ffd766";
  c.fill();

  const swing = (at: number) => Math.sin(time * 4.6 - at * 5.2) * 1.5 * s * at + at * at * 1.4 * s;
  for (let i = 0; i < slices; i++) {
    const a = i / slices, sx = a * (art?.canvas.width ?? 1), sw = (art?.canvas.width ?? 1) / slices, dx = x + 1.1 * s + a * width, dy = clothTop + swing(a), dw = width / slices + 0.6;
    if (art) c.drawImage(art.canvas, sx, 0, sw, art.canvas.height, dx, dy, dw, height);
    else { c.fillStyle = "#ff5a3c"; c.fillRect(dx, dy, dw, height); }
    const fold = Math.cos(time * 4.6 - a * 5.2) * a;
    c.fillStyle = fold > 0 ? `rgba(255,255,255,${(fold * 0.2).toFixed(3)})` : `rgba(8,24,40,${(-fold * 0.26).toFixed(3)})`;
    c.fillRect(dx, dy, dw, height);
  }
  c.strokeStyle = `${DARK}.38)`;
  c.lineWidth = Math.max(0.6, 0.55 * s);
  c.beginPath();
  for (let i = 0; i <= slices; i++) c.lineTo(x + 1.1 * s + (i / slices) * width, clothTop + swing(i / slices));
  for (let i = slices; i >= 0; i--) c.lineTo(x + 1.1 * s + (i / slices) * width, clothTop + swing(i / slices) + height);
  c.closePath();
  c.stroke();
  c.restore();
}

/** Dimples, evenly spread over the ball. */
const dimples = (count: number) => Array.from({ length: count }, (_, i) => { const z = 1 - (2 * i + 1) / count, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), z]; });
const FEW = dimples(26), MANY = dimples(170);

/** Keeps track of how the ball has turned. */
export class Spin {
  private m = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  /** `dx`, `dy` in ball radii. */
  roll(dx: number, dy: number) {
    const angle = Math.hypot(dx, dy);
    if (angle < 1e-4) return;
    const ax = -dy / angle, ay = dx / angle, co = Math.cos(angle), si = Math.sin(angle), t = 1 - co, m = this.m;
    const r = [t * ax * ax + co, t * ax * ay, si * ay, t * ax * ay, t * ay * ay + co, -si * ax, -si * ay, si * ax, co];
    this.m = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => r[row * 3] * m[col] + r[row * 3 + 1] * m[3 + col] + r[row * 3 + 2] * m[6 + col]));
  }

  at([x, y, z]: number[]) { const m = this.m; return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z]; }
}

export function drawBall(c: Ctx, x: number, y: number, r: number, spin?: Spin, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  c.beginPath();
  c.ellipse(x + r * 0.42, y + r * 0.55, r * 1.06, r * 0.92, 0.5, 0, Math.PI * 2);
  c.fillStyle = `${DARK}.34)`;
  c.fill();
  const body = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.1, x, y, r * 1.05);
  body.addColorStop(0, "#ffffff");
  body.addColorStop(0.62, "#f3f6f6");
  body.addColorStop(1, "#b7c5c9");
  circle(c, x, y, r);
  c.fillStyle = body;
  c.fill();
  const large = r > 30, size = large ? 0.062 : 0.13;
  if (spin && r > 4) for (const dimple of large ? MANY : FEW) {
    const [dx, dy, dz] = spin.at(dimple);
    if (dz < 0.12) continue;
    c.fillStyle = `rgba(70,96,106,${(0.3 * dz).toFixed(3)})`;
    c.beginPath();
    c.ellipse(x + dx * r * 0.92, y + dy * r * 0.92, r * size, r * size * Math.max(0.35, dz), Math.atan2(dy, dx) + Math.PI / 2, 0, Math.PI * 2);
    c.fill();
  }
  circle(c, x, y, r);
  c.lineWidth = Math.max(0.8, r * 0.09);
  c.strokeStyle = "rgba(24,56,62,.5)";
  c.stroke();
  c.restore();
}

/** Yellow for a tap, red for a full stroke. */
export function powerColour(power: number): string {
  const stops = [[255, 226, 120], [255, 176, 66], [255, 118, 58], [233, 58, 52]], at = Math.max(0, Math.min(0.999, power)) * 3, i = Math.floor(at), f = at - i;
  return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f)).join(",")})`;
}

/** The band that is pulled back: a wedge behind the ball, longer and redder with power, and a ring that closes at full power. */
export function drawPull(c: Ctx, x: number, y: number, dx: number, dy: number, power: number, r: number, s: number, alpha = 1) {
  const near = r + 7.5 * s, far = near + (10 + 46 * power) * s, wide = (3 + 3.6 * power) * s, back = Math.atan2(-dy, -dx);
  c.save();
  c.globalAlpha = alpha;
  // The ring stays readable when the wedge leaves the screen.
  c.lineCap = "butt";
  for (const [width, colour, share] of [[5.4 * s, `${DARK}.42)`, 1], [3 * s, "rgba(255,255,255,.42)", 1], [3 * s, powerColour(power), power]] as const) {
    c.beginPath();
    c.arc(x, y, r + 4.2 * s, back - Math.PI * share, back + Math.PI * share);
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.stroke();
  }
  c.lineCap = "round";
  const path = () => {
    c.beginPath();
    c.moveTo(x - dx * near - dy * wide * 0.32, y - dy * near + dx * wide * 0.32);
    c.lineTo(x - dx * far - dy * wide, y - dy * far + dx * wide);
    c.quadraticCurveTo(x - dx * (far + wide * 0.9), y - dy * (far + wide * 0.9), x - dx * far + dy * wide, y - dy * far - dx * wide);
    c.lineTo(x - dx * near + dy * wide * 0.32, y - dy * near - dx * wide * 0.32);
    c.closePath();
  };
  path();
  c.lineJoin = "round";
  c.lineWidth = 3.2 * s;
  c.strokeStyle = `${DARK}.42)`;
  c.stroke();
  c.lineWidth = 1.5 * s;
  c.strokeStyle = "#ffffff";
  c.stroke();
  c.fillStyle = powerColour(power);
  c.fill();
  // Rungs show the power without colour.
  c.strokeStyle = "rgba(255,255,255,.75)";
  c.lineWidth = 1.1 * s;
  for (let k = 1; k < 5 * power; k++) {
    const t = k / 5 / Math.max(0.2, power), at = near + (far - near) * t, half = wide * (0.32 + 0.68 * t) * 0.8;
    c.beginPath();
    c.moveTo(x - dx * at - dy * half, y - dy * at + dx * half);
    c.lineTo(x - dx * at + dy * half, y - dy * at - dx * half);
    c.stroke();
  }
  c.restore();
}

/** Dots along a line of screen points, getting smaller and fainter towards the end. */
export function drawDots(c: Ctx, points: readonly number[], gap: number, s: number, alpha = 1) {
  let length = 0;
  for (let i = 2; i < points.length; i += 2) length += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  const dots: number[] = [];
  let next = gap * 1.5, gone = 0;
  for (let i = 2; i < points.length; i += 2) {
    const dx = points[i] - points[i - 2], dy = points[i + 1] - points[i - 1], d = Math.hypot(dx, dy);
    while (d > 0 && next <= gone + d) { const t = (next - gone) / d; dots.push(points[i - 2] + dx * t, points[i - 1] + dy * t, next / length); next += gap; }
    gone += d;
  }
  c.save();
  for (const [grow, colour] of [[1.1 * s, `${DARK}.4)`], [0, "#ffffff"]] as const) for (let i = 0; i < dots.length; i += 3) {
    const t = dots[i + 2];
    c.globalAlpha = alpha * (1 - t * 0.55);
    circle(c, dots[i], dots[i + 1], (2.35 - 1.05 * t) * s + grow);
    c.fillStyle = colour;
    c.fill();
  }
  c.restore();
}

/** A name on the map: dark letters with a light rim, readable on grass, snow and sand. */
export function drawLabel(c: Ctx, text: string, x: number, y: number, font: string, strong = false) {
  c.save();
  c.font = font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = strong ? 5 : 3.6;
  c.strokeStyle = strong ? "#ffffff" : "rgba(255,255,255,.86)";
  c.strokeText(text, x, y);
  c.fillStyle = strong ? "#0d2f33" : "#1d443f";
  c.fillText(text, x, y);
  c.restore();
}
