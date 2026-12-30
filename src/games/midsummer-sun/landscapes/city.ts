import { between, darker, flat, lift, line, pane, pick, rect, shape, sheet, blob, type Brush } from "../paper";
import { dhow, needle, suspensionBridge } from "../landmarks";
import { bush, meadow, palm, poplar, roundTree, umbrellaPine } from "../plants";
import { flatHouse, gable, tower } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

const PALE = ["#b4c6e2", "#c3d1e8", "#a7bcdc"], WALLS = ["#e8c98f", "#e6a98c", "#d98f7a", "#f0dfc0", "#b9c9d8", "#c9b2d6", "#f3ead8"], ROOFS = ["#a8604c", "#6b5a6e", "#7b4b45", "#565f7a"];

const LIGHT_WALLS = ["#fbf3e2", "#f3dcb2", "#ffffff", "#ecd0a0", "#f7e6d2", "#e6c9a8"];

/**
 * A big city at the water: a skyline, a promenade and a park. With "palms" it
 * lies in a warm country, flat roofs and wooden boats instead of gables and a
 * stone bridge; with "towers" the skyline comes up to the promenade.
 */
export const city: Plan = (has) => {
  const warm = has("palms"), towers = has("towers");
  const tree = (b: Brush, x: number, y: number, h: number, color?: string) => { lift(b, 0.05); if (warm) palm(b, x, y, h * 1.12, x > 0 ? -0.07 : 0.07); else if (has("pines") && b.random() < 0.75) umbrellaPine(b, x, y, h * 1.08); else if (Math.abs(x) > 1.5 && b.random() < 0.35) poplar(b, x, y, h); else roundTree(b, x, y, h, color); };
  return [
  {
    depth: 0, top: 0.95, body: 0.05, foot: null,
    paint(b) {
      for (let x = -b.wide; x < b.wide; x += between(b, 0.07, 0.13)) {
        const w = between(b, 0.08, 0.14), h = 0.05 + aside(x, 0.35, 1.1) * between(b, 0.2, 0.52) + between(b, 0, 0.05);
        lift(b, 0.02, 0.14);
        tower(b, x, 0.04, w, h, pick(b, PALE), b.random() > 0.8 ? "spire" : b.random() > 0.6 ? "step" : "flat");
      }
      flat(b);
    },
  },
  {
    depth: 0.03, top: 0.85, body: 0.06, foot: null,
    paint(b) {
      for (let x = -b.wide; x < b.wide; x += between(b, 0.12, 0.2)) {
        const side = aside(x, 0.5, 1.05);
        if (side < 0.06) continue;
        lift(b, 0.03, 0.2);
        tower(b, x, 0.05, between(b, 0.12, 0.19), 0.06 + side * between(b, 0.16, 0.6), pick(b, ["#8fa9d0", "#9d9fcf", "#7f9cc6", "#c6b3a8"]), b.random() > 0.78 ? "spire" : b.random() > 0.55 ? "step" : "flat");
      }
      if (has("needle")) { lift(b, 0.03, 0.2); needle(b, 0.52, 0.05, 0.86); }
      flat(b);
      // The far bank with its trees
      sheet(b, across(b, (x) => 0.012 + waves(0.006, 3)(x)), ["#8fb58a", "#7aa57a"], { shadow: 0, to: 0.055 });
      for (let x = -b.wide; x < b.wide; x += between(b, 0.05, 0.1)) blob(b, x, 0.012, between(b, 0.022, 0.04), between(b, 0.02, 0.034), b.c(pick(b, ["#7fae7c", "#6fa06f", "#8dba84"])));
    },
  },
  { depth: 0.07, top: 0.02, body: 1.4, foot: null, water: "#5a9ac4", paint: ripples },
  // The wreath frames what stands close to the horizon; a stone bridge is low enough to lie in front of it.
  {
    depth: has("suspension") || warm ? 0.09 : 0.2, top: 0.66, body: 0.16, foot: null,
    paint(b) {
      if (has("suspension")) suspensionBridge(b, -0.03, 0.42, 0.42);
      else if (warm) for (const [x, y, h] of [[-0.34, 0.0, 0.3], [0.12, -0.04, 0.17], [1.95, 0.08, 0.42], [-2.1, 0.1, 0.42], [3.3, 0.08, 0.4]] as const) dhow(b, x, y, h);
      else stoneBridge(b);
    },
  },
  {
    depth: 0.42, top: 0.95, body: 0.9, foot: "#9a9fb3",
    paint(b) {
      const row = towers ? blocks : warm ? flatRoofs : houses;
      row(b, -1, 0.8);
      row(b, 1, 0.74);
      for (const [x, h] of [[-0.62, 0.3], [0.58, 0.32], [-0.44, 0.24]] as const) tree(b, x, 0.03, warm ? h * 1.3 : h, x > 0 ? "#6cae58" : "#5fa352");
      flat(b);
      sheet(b, across(b, () => 0.03, 0.4), warm ? ["#f0dfc0", "#c9b394"] : ["#d5cbbf", "#9a9fb3"], { shadow: 0.03 });
      for (let x = -b.wide; x < b.wide; x += 0.1) line(b, [[x, 0.035], [x - 0.01, 0.085]], b.c(warm ? "#d3bd98" : "#b9b0a8"), 0.006);
      line(b, [[-b.wide - 0.1, 0.085], [b.wide + 0.1, 0.085]], b.c(warm ? "#d3bd98" : "#b9b0a8"), 0.008);
    },
  },
  {
    depth: 0.6, top: 0.95, body: 0.9, foot: "#4f8f4b",
    paint(b) {
      const ground = (x: number) => 0.05 - aside(x, 0.2, 1.3) * 0.1 + waves(0.012, 4)(x);
      for (let x = 1.55; x < b.wide; x += between(b, 0.34, 0.6)) tree(b, x, ground(x) + 0.03, between(b, 0.55, 0.8));
      for (let x = -1.6; x > -b.wide; x -= between(b, 0.34, 0.6)) tree(b, x, ground(x) + 0.03, between(b, 0.55, 0.8), "#6cae58");
      tree(b, 1.2, ground(1.2) + 0.03, 0.58, "#6cae58");
      tree(b, -1.2, ground(-1.2) + 0.03, 0.66);
      flat(b);
      for (const x of [-0.8, 0.82]) { line(b, [[x, ground(x) + 0.02], [x, ground(x) - 0.3]], b.c("#3d4663"), 0.014); pane(b, x - 0.02, ground(x) - 0.35, 0.04, 0.05, true, "#f4edd8"); shape(b, [[x - 0.032, ground(x) - 0.348], [x, ground(x) - 0.385], [x + 0.032, ground(x) - 0.348]], b.c("#3d4663")); }
      for (let x = -b.wide; x < b.wide; x += between(b, 0.3, 0.55)) { lift(b, 0.02, 0.2); bush(b, x, ground(x) + 0.03, between(b, 0.05, 0.08), "#5b9f50"); }
      flat(b);
      sheet(b, across(b, ground), ["#8cc065", "#4f8f4b"], { shadow: 0.04 });
      // A path through the park
      b.ctx.beginPath();
      b.ctx.moveTo(-0.04, ground(0) + 0.02);
      b.ctx.bezierCurveTo(-0.3, 0.3, 0.34, 0.42, -0.12, 0.92);
      b.ctx.lineTo(0.42, 0.92);
      b.ctx.bezierCurveTo(0.62, 0.42, -0.06, 0.26, 0.06, ground(0) + 0.02);
      b.ctx.fillStyle = b.c("#ead9b8");
      b.ctx.fill();
    },
  },
  {
    depth: 0.86, top: 0.3, body: 0.5, foot: "#2f6f3c",
    paint(b) {
      const ground = (x: number) => 0.03 - aside(x, 0.2, 1.5) * 0.1 + waves(0.02, 8)(x);
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.02, { blades: Math.round(b.wide * 60), flowers: Math.round(b.wide * 16), size: 0.13, green: "#3f8a43" });
      sheet(b, across(b, ground), ["#4c9548", "#2f6f3c"], { shadow: 0.03, edge: 0.25 });
    },
  },
  ];
};

function houses(b: Brush, side: 1 | -1, start: number) {
  for (let x = start; x < b.wide + 0.2;) {
    const w = between(b, 0.17, 0.24), floors = x < 1 ? 2 : pick(b, [2, 3, 3]);
    lift(b, 0.035);
    gable(b, side * (x + w / 2), 0.05, w, 0.12 * floors, { wall: pick(b, WALLS), roof: pick(b, ROOFS) }, floors, 2);
    x += w * 1.02;
  }
  flat(b);
  rect(b, side > 0 ? start : -b.wide - 0.2, 0.02, b.wide + 0.2 - start, 0.03, b.c(darker("#d5cbbf", 0.1)));
}

function flatRoofs(b: Brush, side: 1 | -1, start: number) {
  for (let x = start; x < b.wide + 0.2;) {
    const w = between(b, 0.18, 0.27), rows = x < 1 ? 1 : pick(b, [1, 2, 2]);
    lift(b, 0.035);
    flatHouse(b, side * (x + w / 2), 0.05, w, 0.17 * rows + between(b, 0, 0.05), pick(b, LIGHT_WALLS), { rows, arch: b.random() > 0.4, steps: b.random() > 0.7 });
    x += w * 1.01;
  }
  flat(b);
}

function blocks(b: Brush, side: 1 | -1, start: number) {
  for (let x = start; x < b.wide + 0.2;) {
    const w = between(b, 0.17, 0.25);
    lift(b, 0.035);
    tower(b, side * (x + w / 2), 0.05, w, between(b, 0.22, 0.34) + aside(x, 0.8, 1.6) * 0.3, pick(b, ["#d9a48c", "#c9cfdf", "#e8d3b0", "#a9b9d6", "#d8b6a0"]), b.random() > 0.7 ? "step" : "flat");
    x += w * 1.03;
  }
  flat(b);
}

function stoneBridge(b: Brush) {
  // A stone bridge over the whole river
  const deck = (x: number) => -0.04 - 0.05 * Math.cos(Math.min(1, Math.abs(x) / 1.4) * 1.57);
  const { ctx } = b, span = 0.46;
  lift(b, 0.03);
  ctx.beginPath();
  ctx.moveTo(-b.wide - 0.2, deck(-9));
  for (let x = -b.wide - 0.1; x <= b.wide + 0.2; x += 0.1) ctx.lineTo(x, deck(x));
  ctx.lineTo(b.wide + 0.2, 0.12);
  for (let x = Math.ceil(b.wide / span) * span + span / 2; x > -b.wide - span; x -= span) {
    ctx.lineTo(x - 0.04, 0.12);
    ctx.ellipse(x - span / 2, 0.12, span / 2 - 0.045, 0.12, 0, 0, Math.PI, true);
    ctx.lineTo(x - span + 0.045, 0.12);
  }
  ctx.closePath();
  ctx.fillStyle = b.c("#d8c4a6");
  ctx.fill();
  flat(b);
  const rail: [number, number][] = [];
  for (let x = -b.wide - 0.1; x <= b.wide + 0.2; x += 0.1) rail.push([x, deck(x) + 0.006]);
  line(b, rail, b.c("#f2e6d0"), 0.018);
  for (let x = -Math.floor(b.wide / span) * span; x < b.wide; x += span) {
    line(b, [[x, deck(x)], [x, deck(x) - 0.1]], b.c("#46506e"), 0.008);
    pane(b, x - 0.012, deck(x) - 0.122, 0.024, 0.026, true, "#f4edd8");
  }
}
