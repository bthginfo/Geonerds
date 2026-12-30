import { between, darker, flat, folded, lift, lighter, line, pane, rect, shape, type Brush } from "./paper";

/** Buildings and boats that say at a glance in which part of the world one is. */

/** A wooden boat with one slanting sail, as on the Nile and in the Gulf. The bow points to the left. */
export function dhow(b: Brush, x: number, y: number, h: number, sail = "#fff6e0", hull = "#9a5f38") {
  const { ctx } = b;
  line(b, [[x + h * 0.02, y - h * 0.06], [x - h * 0.04, y - h * 0.76]], b.c("#7a5238"), h * 0.025);
  lift(b, 0.02, 0.2);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.42, y - h * 0.2);
  ctx.quadraticCurveTo(x - h * 0.02, y - h * 0.5, x + h * 0.26, y - h * 1.04);
  ctx.quadraticCurveTo(x + h * 0.34, y - h * 0.5, x + h * 0.3, y - h * 0.17);
  ctx.quadraticCurveTo(x - h * 0.05, y - h * 0.1, x - h * 0.42, y - h * 0.2);
  ctx.fillStyle = b.c(sail);
  ctx.fill();
  flat(b);
  ctx.beginPath();
  ctx.moveTo(x + h * 0.26, y - h * 1.04);
  ctx.quadraticCurveTo(x + h * 0.34, y - h * 0.5, x + h * 0.3, y - h * 0.17);
  ctx.quadraticCurveTo(x + h * 0.2, y - h * 0.14, x + h * 0.08, y - h * 0.14);
  ctx.quadraticCurveTo(x + h * 0.24, y - h * 0.5, x + h * 0.26, y - h * 1.04);
  ctx.fillStyle = b.c(darker(sail, 0.12));
  ctx.fill();
  line(b, [[x - h * 0.44, y - h * 0.19], [x + h * 0.27, y - h * 1.06]], b.c("#7a5238"), h * 0.022);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.5, y - h * 0.17);
  ctx.quadraticCurveTo(x - h * 0.1, y - h * 0.05, x + h * 0.46, y - h * 0.18);
  ctx.quadraticCurveTo(x + h * 0.4, y + h * 0.04, x + h * 0.22, y + h * 0.04);
  ctx.lineTo(x - h * 0.24, y + h * 0.04);
  ctx.quadraticCurveTo(x - h * 0.4, y, x - h * 0.5, y - h * 0.17);
  ctx.fillStyle = b.c(hull);
  ctx.fill();
  line(b, [[x - h * 0.47, y - h * 0.155], [x - h * 0.02, y - h * 0.088], [x + h * 0.44, y - h * 0.165]], b.c(lighter(hull, 0.45)), h * 0.025, true);
}

/** One of the pyramids of Giza, seen a little from the side. */
export function pyramid(b: Brush, x: number, y: number, h: number) {
  const edge = x + h * 0.26;
  shape(b, [[x - h, y], [x, y - h], [edge, y]], b.c("#efcd93"));
  shape(b, [[x, y - h], [x + h * 0.92, y], [edge, y]], b.c("#c89c62"));
  flat(b);
  for (let row = 1; row < 7; row++) { const t = row / 7; line(b, [[x - h * t, y - h * (1 - t)], [x + h * 0.26 * t, y - h * (1 - t)]], b.c("#dcb67a"), h * 0.012); }
}

/** A round felt tent of the steppe: white wall, low roof, painted door. */
export function yurt(b: Brush, x: number, y: number, w: number) {
  const eaves = y - w * 0.27;
  folded(b, x + w * 0.1, (fill) => shape(b, [[x - w * 0.48, y], [x - w * 0.5, eaves], [x - w * 0.12, y - w * 0.47], [x + w * 0.12, y - w * 0.47], [x + w * 0.5, eaves], [x + w * 0.48, y]], fill), "#fbf7ee", "#dcd5c8");
  flat(b);
  line(b, [[x - w * 0.5, eaves], [x + w * 0.5, eaves]], b.c("#c9b79a"), w * 0.03);
  line(b, [[x - w * 0.49, y - w * 0.13], [x + w * 0.49, y - w * 0.13]], b.c("#c9b79a"), w * 0.02);
  rect(b, x - w * 0.1, y - w * 0.485, w * 0.2, w * 0.035, b.c("#d9742f"));
  rect(b, x - w * 0.09, y - w * 0.25, w * 0.18, w * 0.25, b.c("#d9742f"));
  pane(b, x - w * 0.055, y - w * 0.21, w * 0.11, w * 0.12, true);
}

/** A tower that grows thinner in steps and ends in a needle, the tallest far around. */
export function needle(b: Brush, x: number, y: number, h: number, color = "#9db6dc") {
  const steps = [[0.1, 0.36], [0.076, 0.56], [0.052, 0.74], [0.03, 0.88]] as const;
  line(b, [[x, y - h * 0.85], [x, y - h]], b.c(darker(color, 0.1)), h * 0.012);
  for (const [half, top] of [...steps].reverse()) folded(b, x, (fill) => shape(b, [[x - half * h, y], [x - half * h * 0.86, y - h * top], [x + half * h * 0.62, y - h * (top - 0.05)], [x + half * h, y]], fill), lighter(color, 0.12), darker(color, 0.12));
  flat(b);
  for (let row = 0; row < 15; row++) { const up = 0.04 + row * 0.055, half = (steps.find(([, top]) => up < top - 0.06) ?? steps[3])[0] * 0.66; for (const side of [-1, 0, 1]) if (b.random() > 0.2 && half > 0.02) pane(b, x + side * half * h * 0.7 - h * 0.008, y - h * up, h * 0.016, h * 0.026, b.random() > 0.35, darker(color, 0.34)); }
}

/** A long bridge on two pylons with its cables. */
export function suspensionBridge(b: Brush, deck: number, h: number, half = 0.68) {
  const steel = b.c("#7486ab"), pale = b.c("#e6ebf4"), top = deck - h, low = deck - h * 0.1, end = half * 2.15;
  /** Height of the main cable: a parabola between the pylons, almost straight beyond them. */
  const cable = (x: number) => { const away = Math.abs(x); return away <= half ? low - (low - top) * (away / half) ** 2 : Math.min(deck, top + (deck - top) * ((away - half) / (end - half)) ** 0.9); };
  const points = (from: number, to: number) => { const list: [number, number][] = []; for (let x = from; x <= to + 0.001; x += 0.04) list.push([x, cable(x)]); return list; };
  for (let x = -end + 0.05; x < end; x += 0.055) line(b, [[x, cable(x)], [x, deck]], steel, 0.0035);
  line(b, points(-end, end), steel, 0.011);
  lift(b, 0.02, 0.24);
  for (const side of [-1, 1]) {
    const x = side * half;
    for (const leg of [-1, 1]) shape(b, [[x + leg * 0.034 - 0.011, deck + 0.13], [x + leg * 0.026 - 0.011, top - 0.015], [x + leg * 0.026 + 0.011, top - 0.015], [x + leg * 0.034 + 0.011, deck + 0.13]], pale);
    for (const up of [0.12, 0.5, 0.94]) rect(b, x - 0.036, deck - h * up - 0.012, 0.072, 0.018, pale);
  }
  rect(b, -b.wide - 0.1, deck - 0.004, b.wide * 2 + 0.2, 0.024, pale);
  flat(b);
  rect(b, -b.wide - 0.1, deck + 0.02, b.wide * 2 + 0.2, 0.008, steel);
  for (let x = -b.wide; x < b.wide; x += between(b, 0.1, 0.2)) pane(b, x, deck - 0.014, 0.022, 0.01, true, "#c25a48");
}
