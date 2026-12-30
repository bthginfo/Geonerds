import { between, blob, darker, flat, folded, lift, lighter, line, pane, rect, shape, type Brush, type Point } from "./paper";

/** Houses, boats, animals and rocks of the paper landscapes. (x, y) is always the foot on the ground, h the height. */

interface House { wall: string; roof?: string; trim?: string; chimney?: boolean; door?: string }

/** A wooden house seen from its long side, with white corner boards. */
export function cottage(b: Brush, x: number, y: number, w: number, { wall, roof = "#4b5468", trim = "#ffffff", chimney = true, door = "#ffffff" }: House) {
  const h = w * 0.42, top = y - h, rise = w * 0.32, over = w * 0.06;
  if (chimney) rect(b, x + w * 0.16, top - rise * 1.12, w * 0.09, rise * 0.8, b.c("#a65f4f"));
  shape(b, [[x - w / 2, y], [x - w / 2, top], [x + w / 2, top], [x + w / 2, y]], b.c(wall));
  flat(b);
  // Boards of the wall
  for (let index = 1; index < 9; index++) line(b, [[x - w / 2 + (index * w) / 9, y], [x - w / 2 + (index * w) / 9, top]], b.c(darker(wall, 0.12)), w * 0.008);
  rect(b, x - w / 2, top, w * 0.035, h, b.c(trim));
  rect(b, x + w / 2 - w * 0.035, top, w * 0.035, h, b.c(trim));
  const hole = (cx: number, wide: number, high: number, low: number) => {
    rect(b, cx - wide / 2 - w * 0.02, y - low - high - w * 0.02, wide + w * 0.04, high + w * 0.04, b.c(trim));
    pane(b, cx - wide / 2, y - low - high, wide, high);
  };
  hole(x - w * 0.27, w * 0.15, h * 0.42, h * 0.3);
  hole(x + w * 0.27, w * 0.15, h * 0.42, h * 0.3);
  rect(b, x - w * 0.075, y - h * 0.74, w * 0.15, h * 0.74, b.c(trim));
  rect(b, x - w * 0.055, y - h * 0.69, w * 0.11, h * 0.69, b.c(darker(door, 0.35)));
  lift(b, 0.02, 0.25);
  shape(b, [[x - w / 2 - over, top + w * 0.02], [x - w / 2 + rise * 0.34, top - rise], [x + w / 2 - rise * 0.34, top - rise], [x + w / 2 + over, top + w * 0.02]], b.c(roof));
  flat(b);
  shape(b, [[x - w / 2 - over, top + w * 0.02], [x + w / 2 + over, top + w * 0.02], [x + w / 2 + over, top - w * 0.01], [x - w / 2 - over, top - w * 0.01]], b.c(lighter(roof, 0.25)));
}

/** The gable end of a house: boat houses, town houses, cabins. */
export function gable(b: Brush, x: number, y: number, w: number, h: number, { wall, roof = "#4b5468", trim = "#ffffff" }: House, floors = 1, columns = 2) {
  const rise = w * 0.5, top = y - h;
  const body = (fill: string) => shape(b, [[x - w / 2, y], [x - w / 2, top], [x, top - rise], [x + w / 2, top], [x + w / 2, y]], fill);
  folded(b, x, body, wall, darker(wall, 0.1));
  flat(b);
  for (let floor = 0; floor < floors; floor++) for (let column = 0; column < columns; column++) {
    const cw = w / (columns + 0.6), cx = x + (column - (columns - 1) / 2) * cw, ch = (h * 0.86) / floors, cy = y - h * 0.1 - floor * ch;
    rect(b, cx - cw * 0.27, cy - ch * 0.7, cw * 0.54, ch * 0.62, b.c(trim));
    pane(b, cx - cw * 0.2, cy - ch * 0.64, cw * 0.4, ch * 0.5, b.random() > 0.35);
  }
  line(b, [[x - w * 0.55, top + w * 0.05], [x, top - rise - w * 0.01], [x + w * 0.55, top + w * 0.05]], b.c(roof), w * 0.075);
}

/** A high-rise with a grid of windows. */
export function tower(b: Brush, x: number, y: number, w: number, h: number, color: string, top: "flat" | "step" | "spire" = "flat") {
  const body = (fill: string) => shape(b, [[x - w / 2, y], [x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y]], fill);
  if (top === "spire") line(b, [[x, y - h], [x, y - h - w * 0.75]], b.c(darker(color, 0.2)), w * 0.05);
  if (top !== "flat") folded(b, x, (fill) => shape(b, [[x - w * 0.3, y - h + 0.001], [x - w * 0.3, y - h - w * 0.28], [x + w * 0.3, y - h - w * 0.28], [x + w * 0.3, y - h + 0.001]], fill), lighter(color, 0.08), darker(color, 0.16));
  folded(b, x, body, color, darker(color, 0.12));
  flat(b);
  const columns = Math.max(2, Math.round(w / 0.045)), rows = Math.floor(h / 0.055);
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const lit = b.random();
    if (lit < 0.12) continue;
    const cw = w / columns;
    pane(b, x - w / 2 + (column + 0.25) * cw, y - h + 0.028 + row * 0.055, cw * 0.5, 0.027, lit > 0.45, darker(color, 0.34));
  }
}

/** A flat-roofed house of clay or stone with small windows. */
export function flatHouse(b: Brush, x: number, y: number, w: number, h: number, color: string, { arch = false, rows = 1, steps = false } = {}) {
  folded(b, x + w * 0.16, (fill) => {
    shape(b, [[x - w / 2, y], [x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y]], fill);
    if (steps) for (let index = 0; index < 5; index++) rect(b, x - w / 2 + (index * w) / 4.5, y - h - w * 0.05, w * 0.11, w * 0.055, fill);
  }, color, darker(color, 0.14));
  flat(b);
  rect(b, x - w / 2, y - h, w, h * 0.05, b.c(lighter(color, 0.35)));
  for (let row = 0; row < rows; row++) for (const column of [-0.28, 0.06, 0.36]) {
    const cx = x + column * w, size = w * 0.1, cy = y - h * (0.42 + row * 0.42) + (rows > 1 ? h * 0.2 : 0);
    if (arch) blob(b, cx, cy - size * 0.55, size / 2, size / 2, b.lamps ? "#ffd977" : b.c(darker(color, 0.5)));
    pane(b, cx - size / 2, cy - size * 0.55, size, size * 1.1, b.random() > 0.25, darker(color, 0.5));
  }
}

/** A rowing boat with its bow to the right. */
export function rowBoat(b: Brush, x: number, y: number, w: number, color = "#c8553d") {
  const { ctx } = b;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, y - w * 0.17);
  ctx.quadraticCurveTo(x - w * 0.44, y + w * 0.05, x - w * 0.26, y + w * 0.05);
  ctx.lineTo(x + w * 0.24, y + w * 0.05);
  ctx.quadraticCurveTo(x + w * 0.46, y + w * 0.03, x + w * 0.56, y - w * 0.22);
  ctx.quadraticCurveTo(x, y - w * 0.08, x - w * 0.5, y - w * 0.17);
  ctx.fillStyle = b.c(color);
  ctx.fill();
  line(b, [[x - w * 0.49, y - w * 0.165], [x, y - w * 0.105], [x + w * 0.55, y - w * 0.21]], b.c("#fff6e6"), w * 0.035, true);
}

export function sailBoat(b: Brush, x: number, y: number, h: number, sail = "#ffffff", hull = "#33538f") {
  shape(b, [[x - h * 0.02, y - h * 0.16], [x - h * 0.02, y - h], [x - h * 0.4, y - h * 0.2]], b.c(sail));
  shape(b, [[x + h * 0.03, y - h * 0.2], [x + h * 0.03, y - h * 0.88], [x + h * 0.32, y - h * 0.22]], b.c(darker(sail, 0.12)));
  shape(b, [[x - h * 0.38, y - h * 0.13], [x + h * 0.4, y - h * 0.13], [x + h * 0.26, y + h * 0.02], [x - h * 0.28, y + h * 0.02]], b.c(hull));
}

/** The Swedish midsummer pole: a cross wrapped in leaves with two rings of flowers. */
export function maypole(b: Brush, x: number, y: number, h: number) {
  const green = b.c("#4f9540"), dark = b.c("#37753a");
  line(b, [[x, y], [x, y - h]], dark, h * 0.045);
  line(b, [[x - h * 0.004, y], [x - h * 0.004, y - h]], green, h * 0.028);
  line(b, [[x - h * 0.27, y - h * 0.74], [x + h * 0.27, y - h * 0.74]], dark, h * 0.045);
  line(b, [[x - h * 0.27, y - h * 0.744], [x + h * 0.27, y - h * 0.744]], green, h * 0.028);
  for (const side of [-1, 1]) {
    const cx = x + side * h * 0.23, cy = y - h * 0.58, r = h * 0.105;
    b.ctx.beginPath();
    b.ctx.arc(cx, cy, r, 0, Math.PI * 2);
    b.ctx.strokeStyle = green;
    b.ctx.lineWidth = h * 0.042;
    b.ctx.stroke();
    for (let index = 0; index < 8; index++) blob(b, cx + Math.cos(index * 0.785) * r, cy + Math.sin(index * 0.785) * r, h * 0.018, h * 0.018, b.c(["#ffffff", "#ffd23f", "#f57fb0", "#5b7cf5"][index % 4]));
    line(b, [[cx, y - h * 0.74], [cx, cy - r]], dark, h * 0.02);
  }
  for (const [dx, dy, color] of [[0, 1, "#ffd23f"], [-0.27, 0.744, "#ffffff"], [0.27, 0.744, "#ffffff"], [0, 0.744, "#f57fb0"], [-0.13, 0.744, "#ffd23f"], [0.13, 0.744, "#5b7cf5"], [0, 0.5, "#ffffff"], [0, 0.3, "#f57fb0"]] as const) blob(b, x + dx * h, y - dy * h, h * 0.026, h * 0.026, b.c(color));
}

/** A midsummer bonfire: a cone of logs, burning. */
export function bonfire(b: Brush, x: number, y: number, h: number) {
  const { ctx } = b;
  ctx.save();
  if (b.lamps) { ctx.shadowColor = "rgba(255,150,60,0.95)"; ctx.shadowBlur = h * b.px * 0.9; }
  const flame = (scale: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(x - h * 0.24 * scale, y - h * 0.1);
    ctx.bezierCurveTo(x - h * 0.36 * scale, y - h * 0.42 * scale, x - h * 0.08 * scale, y - h * 0.5 * scale, x - h * 0.05 * scale, y - h * scale);
    ctx.bezierCurveTo(x + h * 0.12 * scale, y - h * 0.78 * scale, x + h * 0.38 * scale, y - h * 0.44 * scale, x + h * 0.24 * scale, y - h * 0.1);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  flame(1, "#ff8a2a");
  flame(0.68, "#ffc23a");
  flame(0.38, "#fff0a8");
  ctx.restore();
  for (const [from, to] of [[-0.3, 0.1], [0.3, -0.1], [-0.16, 0.2], [0.17, -0.2]] as const) line(b, [[x + from * h, y], [x + to * h, y - h * 0.26]], b.c("#6a4630"), h * 0.06);
}

export function giraffe(b: Brush, x: number, y: number, h: number, way: 1 | -1 = 1) {
  const color = b.c("#d9a24c"), dark = b.c("#a86f30"), at = (dx: number, dy: number): Point => [x + dx * h * way, y - dy * h];
  for (const [dx, foot] of [[-0.14, -0.16], [-0.08, -0.06], [0.1, 0.1], [0.15, 0.17]] as const) line(b, [at(dx, 0.42), at(foot, 0)], dx < 0 && foot === -0.06 ? dark : color, h * 0.034);
  shape(b, [at(-0.19, 0.5), at(-0.12, 0.56), at(0.1, 0.62), at(0.2, 0.58), at(0.18, 0.4), at(-0.15, 0.38)], color);
  shape(b, [at(0.07, 0.6), at(0.19, 0.56), at(0.31, 0.93), at(0.25, 0.96)], color);
  shape(b, [at(0.23, 0.97), at(0.29, 1), at(0.43, 0.9), at(0.4, 0.86), at(0.29, 0.88)], color);
  line(b, [at(0.265, 0.98), at(0.255, 1.05)], dark, h * 0.018);
  line(b, [at(-0.19, 0.5), at(-0.23, 0.32)], dark, h * 0.014);
  for (const [dx, dy] of [[-0.1, 0.49], [0, 0.53], [0.09, 0.5], [0.02, 0.45], [-0.06, 0.43], [0.14, 0.62], [0.19, 0.72], [0.24, 0.83]] as const) blob(b, x + dx * h * way, y - dy * h, h * 0.021, h * 0.021, dark);
}

/** A mountain folded along its ridge, with or without a cap of snow. (x, y) is the middle of its foot. */
export function peak(b: Brush, x: number, y: number, h: number, half: number, color: string, snow = 0.34, turn = 0.08) {
  const tip: Point = [x + half * turn, y - h], j = () => between(b, -0.05, 0.05);
  const left: Point[] = [[x - half, y], [x - half * (0.62 + j()), y - h * (0.34 + j())], [x - half * (0.36 + j()), y - h * (0.56 + j())], [x - half * (0.18 + j()), y - h * (0.8 + j())]];
  const right: Point[] = [[x + half * (0.26 + j()), y - h * (0.8 + j())], [x + half * (0.44 + j()), y - h * (0.54 + j())], [x + half * (0.7 + j()), y - h * (0.3 + j())], [x + half, y]];
  const ridge: Point[] = [[tip[0] + half * 0.05, y - h * 0.76], [tip[0] - half * 0.05, y - h * 0.54], [tip[0] + half * 0.1, y - h * 0.26], [tip[0] + half * 0.02, y]];
  shape(b, [...left, tip, ...right], b.c(lighter(color, 0.12)));
  flat(b);
  shape(b, [tip, ...right, ...ridge.slice().reverse()], b.c(darker(color, 0.12)));
  if (snow <= 0) return;
  // The cap follows both slopes down to the snow line and ends in tongues.
  const { ctx } = b, edge = y - h * (1 - snow), deep = h * snow;
  const cap = (points: readonly Point[], fill: string) => {
    ctx.save();
    ctx.beginPath();
    [...left, tip, ...right].forEach(([px, py], index) => (index ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.clip();
    shape(b, points, fill);
    ctx.restore();
  };
  const tongues: Point[] = [];
  for (let step = 0; step <= 8; step++) tongues.push([x - half * 0.72 + step * half * 0.2, edge + (step % 2 ? 0.3 : -0.12) * deep + j() * h]);
  cap([[x - half, y - h * 1.1], ...tongues, [x + half, y - h * 1.1]], b.c("#f4f8ff"));
  ctx.save();
  ctx.beginPath();
  [tip, ...right, ...ridge.slice().reverse()].forEach(([px, py], index) => (index ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.clip();
  shape(b, [[x - half, y - h * 1.1], ...tongues, [x + half, y - h * 1.1]], b.c("#c4d4ec"));
  ctx.restore();
}

/** A white lighthouse with a red band; its lamp burns at night. */
export function lighthouse(b: Brush, x: number, y: number, h: number) {
  const body = (from: number, to: number, bright: string) => folded(b, x, (fill) => shape(b, [[x - h * (0.13 - from * 0.05), y - h * from], [x - h * (0.13 - to * 0.05), y - h * to], [x + h * (0.13 - to * 0.05), y - h * to], [x + h * (0.13 - from * 0.05), y - h * from]], fill), bright, darker(bright, 0.14));
  body(-0.02, 0.74, "#fbfaf4");
  body(0.26, 0.5, "#c94a34");
  rect(b, x - h * 0.13, y - h * 0.78, h * 0.26, h * 0.045, b.c("#3d4660"));
  pane(b, x - h * 0.07, y - h * 0.91, h * 0.14, h * 0.13, true, "#bcd5ea");
  shape(b, [[x - h * 0.1, y - h * 0.9], [x, y - h * 1.02], [x + h * 0.1, y - h * 0.9]], b.c("#c94a34"));
}

/** A drifting block of ice: a bright face, a blue one and its foot under water. */
export function iceberg(b: Brush, x: number, y: number, w: number, h: number) {
  const top: Point[] = [[x - w * 0.5, y], [x - w * 0.44, y - h * 0.46], [x - w * 0.24, y - h * 0.62], [x - w * 0.12, y - h], [x + w * 0.1, y - h * 0.78], [x + w * 0.22, y - h * 0.44], [x + w * 0.42, y - h * 0.34], [x + w * 0.5, y]];
  shape(b, top, b.c("#f3f9ff"));
  flat(b);
  shape(b, [[x - w * 0.12, y - h], [x + w * 0.1, y - h * 0.78], [x + w * 0.22, y - h * 0.44], [x + w * 0.42, y - h * 0.34], [x + w * 0.5, y], [x - w * 0.02, y], [x + w * 0.02, y - h * 0.4]], b.c("#bcd6ef"));
  shape(b, [[x - w * 0.02, y], [x + w * 0.02, y - h * 0.4], [x - w * 0.12, y - h], [x - w * 0.16, y - h * 0.3]], b.c("#dcebfa"));
  shape(b, [[x - w * 0.47, y], [x + w * 0.48, y], [x + w * 0.34, y + h * 0.09], [x - w * 0.3, y + h * 0.09]], b.night ? "rgba(120,170,240,0.25)" : "rgba(140,210,235,0.6)");
}

/** A polar station on stilts, high enough for the snow to blow through underneath. */
export function station(b: Brush, x: number, y: number, w: number, color = "#c23b3b") {
  const h = w * 0.2, low = y - w * 0.12;
  for (const dx of [-0.42, -0.2, 0.02, 0.24, 0.44]) line(b, [[x + dx * w, y], [x + dx * w, low]], b.c("#59627c"), w * 0.018);
  shape(b, [[x - w * 0.5, low], [x - w * 0.47, low - h], [x + w * 0.47, low - h], [x + w * 0.5, low]], b.c(color));
  flat(b);
  rect(b, x - w * 0.47, low - h, w * 0.94, h * 0.16, b.c(lighter(color, 0.35)));
  rect(b, x - w * 0.49, low - h * 0.2, w * 0.98, h * 0.2, b.c(darker(color, 0.3)));
  for (let index = 0; index < 9; index++) pane(b, x - w * 0.42 + index * w * 0.098, low - h * 0.7, w * 0.05, h * 0.34, index % 4 !== 2, "#2f4468");
  rect(b, x - w * 0.12, low - h * 1.5, w * 0.24, h * 0.5, b.c("#e8edf6"));
  pane(b, x - w * 0.09, low - h * 1.38, w * 0.18, h * 0.2, true, "#2f4468");
  line(b, [[x + w * 0.36, low - h], [x + w * 0.36, low - h * 2.7]], b.c("#59627c"), w * 0.012);
  blob(b, x - w * 0.33, low - h * 1.18, w * 0.055, w * 0.055, b.c("#ffffff"));
}

export function penguin(b: Brush, x: number, y: number, h: number, way: 1 | -1 = 1) {
  blob(b, x, y - h * 0.46, h * 0.21, h * 0.46, b.c("#27304e"));
  blob(b, x + way * h * 0.05, y - h * 0.42, h * 0.14, h * 0.36, b.c("#fbfbf6"));
  blob(b, x + way * h * 0.01, y - h * 0.87, h * 0.12, h * 0.12, b.c("#27304e"));
  blob(b, x + way * h * 0.055, y - h * 0.74, h * 0.055, h * 0.075, b.c("#f6b73c"));
  shape(b, [[x + way * h * 0.1, y - h * 0.9], [x + way * h * 0.23, y - h * 0.85], [x + way * h * 0.1, y - h * 0.82]], b.c("#3a4260"));
  shape(b, [[x - way * h * 0.17, y - h * 0.66], [x - way * h * 0.27, y - h * 0.3], [x - way * h * 0.14, y - h * 0.36]], b.c("#1f2743"));
}
