import { between, blob, darker, flat, folded, lift, lighter, line, pick, rect, shape, type Brush, type Point } from "./paper";

/** Trees, grass and flowers of the paper landscapes. (x, y) is always the foot on the ground, h the height. */

export function spruce(b: Brush, x: number, y: number, h: number, color = "#2f7150") {
  const tiers = 4;
  rect(b, x - h * 0.025, y - h * 0.12, h * 0.05, h * 0.13, b.c("#6a4a3a"));
  const outline = (fill: string) => {
    const left: Point[] = [], right: Point[] = [];
    for (let tier = 0; tier < tiers; tier++) {
      const low = y - h * (0.08 + ((tiers - 1 - tier) * 0.88) / tiers), half = h * (0.075 + 0.062 * (tier + 1));
      left.push([x - half, low], [x - half * 0.46, low - h * 0.015]);
      right.push([x + half, low], [x + half * 0.46, low - h * 0.015]);
    }
    shape(b, [[x, y - h], ...left.slice(0, -1), [x, y - h * 0.06], ...right.slice(0, -1).reverse()], fill);
  };
  folded(b, x, outline, lighter(color, 0.12), darker(color, 0.2));
}

/** A crown cut in one piece like a leaf, wavy at the edge, folded along the trunk. */
function crown(b: Brush, x: number, y: number, half: number, high: number, bright: string, dark: string, narrow = 0.62) {
  const { ctx } = b, bumps = 7;
  const outline = (fill: string) => {
    const at = (t: number, side: number): Point => {
      const wide = Math.sin(Math.PI * t ** narrow) ** 0.82;
      return [x + side * half * wide, y - high * t];
    };
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (const side of [1, -1]) for (let step = 0; step < bumps; step++) {
      const from = side > 0 ? step / bumps : 1 - step / bumps, to = side > 0 ? (step + 1) / bumps : 1 - (step + 1) / bumps;
      const [ex, ey] = at(to, side), [mx, my] = at((from + to) / 2, side);
      ctx.quadraticCurveTo(x + (mx - x) * 1.2, my - high * 0.012, ex, ey);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  folded(b, x, outline, bright, dark);
}

/** White bark with dark marks, and a light crown through which the branches show. */
export function birch(b: Brush, x: number, y: number, h: number, color = "#86c25a") {
  const bark = b.c("#f7f5ee"), ink = b.c("#4a4750");
  const trunk = (from: number, to: number) => shape(b, [[x - h * 0.021 * (1 - from), y - h * from], [x - h * 0.021 * (1 - to), y - h * to], [x + h * 0.021 * (1 - to), y - h * to], [x + h * 0.021 * (1 - from), y - h * from]], bark);
  trunk(-0.02, 0.5);
  crown(b, x, y - h * 0.24, h * 0.2, h * 0.76, lighter(color, 0.12), darker(color, 0.1), 0.72);
  flat(b);
  trunk(0.2, 0.82);
  for (const [from, dx, up] of [[0.42, -0.1, 0.14], [0.5, 0.11, 0.14], [0.6, -0.08, 0.12], [0.67, 0.07, 0.1]] as const) line(b, [[x, y - h * from], [x + dx * h, y - h * (from + up)]], bark, h * 0.011);
  for (let mark = 0; mark < 6; mark++) line(b, [[x - h * 0.012 * (mark % 2), y - h * (0.05 + mark * 0.075)], [x + h * 0.014 * ((mark + 1) % 2), y - h * (0.052 + mark * 0.075)]], ink, h * 0.011);
}

export function roundTree(b: Brush, x: number, y: number, h: number, color = "#5fa352") {
  const wood = b.c("#7a5641");
  line(b, [[x, y], [x, y - h * 0.4]], wood, h * 0.055);
  crown(b, x, y - h * 0.26, h * 0.32, h * 0.74, lighter(color, 0.12), darker(color, 0.14), 0.84);
  flat(b);
  line(b, [[x, y - h * 0.2], [x, y - h * 0.72]], wood, h * 0.028);
  for (const [from, dx, up] of [[0.4, -0.13, 0.14], [0.47, 0.14, 0.13], [0.57, -0.09, 0.12]] as const) line(b, [[x, y - h * from], [x + dx * h, y - h * (from + up)]], wood, h * 0.016);
}

/** A poplar or cypress: a slim flame. */
export function poplar(b: Brush, x: number, y: number, h: number, color = "#4c8a4e") {
  line(b, [[x, y], [x, y - h * 0.2]], b.c("#7a5641"), h * 0.035);
  crown(b, x, y - h * 0.08, h * 0.1, h * 0.92, lighter(color, 0.1), darker(color, 0.18), 0.6);
  flat(b);
}

/** Stone pine: a flat umbrella on a tall trunk. */
export function umbrellaPine(b: Brush, x: number, y: number, h: number, color = "#3f7d4d") {
  line(b, [[x, y], [x + h * 0.02, y - h * 0.4], [x - h * 0.02, y - h * 0.75]], b.c("#8a5a3e"), h * 0.05, true);
  line(b, [[x, y - h * 0.55], [x + h * 0.16, y - h * 0.76]], b.c("#8a5a3e"), h * 0.03);
  for (const [dx, dy, rx, ry] of [[-0.2, -0.78, 0.2, 0.1], [0.2, -0.79, 0.2, 0.1], [0, -0.87, 0.27, 0.13]] as const)
    folded(b, x + dx * h, (fill) => blob(b, x + dx * h, y + dy * h, rx * h, ry * h, fill), lighter(color, 0.1), darker(color, 0.2));
}

/** A date palm or a coconut palm, depending on how far it leans. */
export function palm(b: Brush, x: number, y: number, h: number, lean = 0.08, color = "#4f9a4f") {
  const { ctx } = b, tx = x + lean * h, ty = y - h * 0.74;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.034, y);
  ctx.quadraticCurveTo(x - h * 0.02 + lean * h * 0.15, y - h * 0.4, tx - h * 0.02, ty);
  ctx.lineTo(tx + h * 0.02, ty);
  ctx.quadraticCurveTo(x + h * 0.03 + lean * h * 0.15, y - h * 0.4, x + h * 0.04, y);
  ctx.closePath();
  ctx.fillStyle = b.c("#a77950");
  ctx.fill();
  flat(b);
  for (let ring = 1; ring < 7; ring++) {
    const t = ring / 7, rx = x + lean * h * t * t, ry = y - h * 0.74 * t;
    line(b, [[rx - h * 0.024, ry], [rx + h * 0.026, ry + h * 0.008]], b.c("#7f5637"), h * 0.01);
  }
  const frond = (angle: number, long: number, fill: string) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(Math.cos(angle) < 0 ? -1 : 1, 1);
    ctx.rotate(Math.cos(angle) < 0 ? Math.PI - angle : angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(long * 0.5, -long * 0.26, long, long * 0.12);
    ctx.quadraticCurveTo(long * 0.55, long * 0.02, 0, 0.02 * h);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  };
  lift(b, 0.02, 0.2);
  [0.55, 2.55, 0.12, 3.0, -0.35, 3.5, -0.8, 3.95, -1.25, 4.4].forEach((angle, index) => frond(angle, h * (index < 2 ? 0.27 : index < 6 ? 0.36 : 0.3), b.c(index % 2 ? darker(color, 0.14) : index > 5 ? lighter(color, 0.14) : color)));
  flat(b);
  blob(b, tx, ty + h * 0.012, h * 0.035, h * 0.03, b.c("#c9853a"));
}

/** Umbrella thorn acacia. */
export function acacia(b: Brush, x: number, y: number, h: number, color = "#7d9a45") {
  line(b, [[x, y], [x - h * 0.02, y - h * 0.34], [x + h * 0.02, y - h * 0.6]], b.c("#6b4a34"), h * 0.055, true);
  line(b, [[x - h * 0.01, y - h * 0.34], [x - h * 0.24, y - h * 0.72]], b.c("#6b4a34"), h * 0.03);
  line(b, [[x + h * 0.005, y - h * 0.42], [x + h * 0.27, y - h * 0.74]], b.c("#6b4a34"), h * 0.03);
  lift(b, 0.025, 0.22);
  const crown = (cx: number, cy: number, half: number, fill: string) => {
    const { ctx } = b;
    ctx.beginPath();
    ctx.moveTo(cx - half, cy);
    ctx.quadraticCurveTo(cx - half * 0.85, cy - h * 0.11, cx - half * 0.3, cy - h * 0.12);
    ctx.quadraticCurveTo(cx + half * 0.2, cy - h * 0.17, cx + half * 0.6, cy - h * 0.1);
    ctx.quadraticCurveTo(cx + half, cy - h * 0.08, cx + half, cy);
    ctx.quadraticCurveTo(cx, cy + h * 0.03, cx - half, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  for (const [dx, dy, half] of [[-0.24, -0.7, 0.24], [0.26, -0.72, 0.24], [0.01, -0.82, 0.36]] as const) folded(b, x + dx * h, (fill) => crown(x + dx * h, y + dy * h, half * h, fill), lighter(color, 0.12), darker(color, 0.16));
  flat(b);
}

/** A tall jungle tree: pale trunk on broad roots, crown in clouds. */
export function giantTree(b: Brush, x: number, y: number, h: number, color = "#3f8a4e") {
  const { ctx } = b;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.09, y);
  ctx.quadraticCurveTo(x - h * 0.025, y - h * 0.1, x - h * 0.022, y - h * 0.7);
  ctx.lineTo(x + h * 0.022, y - h * 0.7);
  ctx.quadraticCurveTo(x + h * 0.025, y - h * 0.1, x + h * 0.09, y);
  ctx.closePath();
  ctx.fillStyle = b.c("#cdbb9c");
  ctx.fill();
  line(b, [[x, y - h * 0.5], [x - h * 0.16, y - h * 0.72]], b.c("#cdbb9c"), h * 0.022);
  line(b, [[x, y - h * 0.46], [x + h * 0.17, y - h * 0.7]], b.c("#cdbb9c"), h * 0.022);
  lift(b, 0.03, 0.22);
  for (const [dx, dy, rx, ry] of [[-0.2, -0.73, 0.18, 0.1], [0.21, -0.72, 0.18, 0.1], [-0.07, -0.85, 0.2, 0.11], [0.12, -0.88, 0.17, 0.1]] as const)
    folded(b, x + dx * h, (fill) => blob(b, x + dx * h, y + dy * h, rx * h, ry * h, fill), lighter(color, 0.12), darker(color, 0.18));
  flat(b);
}

export function bush(b: Brush, x: number, y: number, r: number, color = "#5a9a4c") {
  for (const [dx, dy, size] of [[-0.7, -0.25, 0.62], [0.7, -0.22, 0.6], [0, -0.5, 0.8]] as const)
    folded(b, x + dx * r, (fill) => blob(b, x + dx * r, y + dy * r, size * r, size * r * 0.9, fill), lighter(color, 0.1), darker(color, 0.14));
}

/** Blades of grass with a few flowers between them. */
export function meadow(b: Brush, from: number, to: number, ground: (x: number) => number, { blades = 60, flowers = 18, size = 0.09, green = "#4e9a45" } = {}) {
  for (let index = 0; index < blades; index++) {
    const x = between(b, from, to), y = ground(x) + between(b, -0.005, 0.03), h = size * between(b, 0.6, 1.3), lean = between(b, -0.3, 0.3) * h;
    b.ctx.beginPath();
    b.ctx.moveTo(x - h * 0.07, y);
    b.ctx.quadraticCurveTo(x, y - h * 0.6, x + lean, y - h);
    b.ctx.quadraticCurveTo(x + h * 0.08, y - h * 0.5, x + h * 0.08, y);
    b.ctx.closePath();
    b.ctx.fillStyle = b.c(pick(b, [green, lighter(green, 0.14), darker(green, 0.12)]));
    b.ctx.fill();
  }
  for (let index = 0; index < flowers; index++) {
    const x = between(b, from, to), h = size * between(b, 0.7, 1.35), y = ground(x) - h, r = size * between(b, 0.13, 0.2), color = pick(b, ["#ffffff", "#ffffff", "#ffd52e", "#f489b8", "#5b7cf5", "#a57be8"]);
    line(b, [[x, ground(x)], [x + 0.004, y]], b.c(darker(green, 0.1)), size * 0.05);
    for (let petal = 0; petal < 6; petal++) blob(b, x + Math.cos(petal * 1.047) * r, y + Math.sin(petal * 1.047) * r, r * 0.62, r * 0.62, b.c(color));
    blob(b, x, y, r * 0.55, r * 0.55, b.c(color === "#ffd52e" ? "#e59b00" : "#ffc21a"));
  }
}

export function reeds(b: Brush, from: number, to: number, y: number, count: number, h = 0.2) {
  for (let index = 0; index < count; index++) {
    const x = between(b, from, to), high = h * between(b, 0.6, 1.15), lean = between(b, -0.12, 0.16) * high;
    line(b, [[x, y + 0.02], [x + lean * 0.4, y - high * 0.6], [x + lean, y - high]], b.c(index % 3 ? "#7fa650" : "#5e8a45"), h * 0.035, true);
    if (index % 4 === 0) line(b, [[x + lean * 0.86, y - high * 0.86], [x + lean * 1.02, y - high * 1.04]], b.c("#7a5236"), h * 0.075);
  }
}

/** A long leaf with a split edge, for the front of a rainforest. */
export function broadLeaf(b: Brush, x: number, y: number, long: number, angle: number, color = "#2f8a4c") {
  const { ctx } = b;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const half = (side: 1 | -1, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(long * 0.2, side * long * 0.3, long * 0.7, side * long * 0.3, long, 0);
    ctx.closePath();
    ctx.fillStyle = b.c(fill);
    ctx.fill();
  };
  half(-1, lighter(color, 0.14));
  half(1, darker(color, 0.1));
  flat(b);
  line(b, [[0, 0], [long * 0.94, 0]], b.c(lighter(color, 0.4)), long * 0.018);
  for (let index = 1; index < 7; index++) for (const side of [-1, 1]) line(b, [[long * index * 0.13, 0], [long * (index * 0.13 + 0.13), side * long * 0.16 * Math.sin(index * 0.42 + 0.3)]], b.c(side < 0 ? lighter(color, 0.3) : lighter(color, 0.08)), long * 0.008);
  ctx.restore();
}
