import { between, blob, darker, flat, lift, lighter, line, pick, sheet } from "../paper";
import { broadLeaf, bush, giantTree, palm } from "../plants";
import { flatHouse, rowBoat } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

const GREENS = ["#3f8a4e", "#56a052", "#2f7a4c", "#6ab05a"];

/** A slow river through the rainforest: canopy, mist, great leaves at the front. */
export const rainforest: Plan = () => [
  {
    depth: 0, top: 0.9, body: 0.05, foot: null,
    paint(b) {
      sheet(b, across(b, (x) => -aside(x, 0.3, 1.6) * 0.38 + waves(0.04, 2)(x) * aside(x, 0.1, 0.9)), ["#9cc3c4", "#b9d6cf"], { edge: 0.25, to: 0.03 });
      const ground = (x: number) => -0.02 - aside(x, 0.35, 1.2) * 0.12 + waves(0.018, 5)(x);
      for (let x = -b.wide; x < b.wide; x += between(b, 0.16, 0.34)) if (Math.abs(x) > 0.55) { lift(b, 0.02, 0.18); giantTree(b, x, ground(x) + 0.05, between(b, 0.22, 0.4), "#6fae86"); }
      for (let x = -b.wide; x < b.wide; x += between(b, 0.05, 0.1)) blob(b, x, ground(x) + 0.01, between(b, 0.05, 0.09), between(b, 0.04, 0.07), b.c(pick(b, ["#7fb88e", "#8fc49a", "#6fae86"])));
      flat(b);
      sheet(b, across(b, (x) => ground(x) + 0.03), ["#7fb88e", "#6fae86"], { shadow: 0, edge: 0, to: 0.03 });
    },
  },
  { depth: 0.02, top: 0.02, body: 1.6, foot: null, water: "#4f9f8c", paint: ripples },
  {
    depth: 0.14, top: 1.1, body: 0.14, foot: null,
    paint(b) {
      for (const side of [-1, 1] as const) {
        const from = side < 0 ? 0.62 : 0.5, ground = (x: number) => 0.05 - Math.min(1, Math.max(0, (x - from) / 0.4)) * 0.1;
        for (let x = from + 0.42; x < b.wide + 0.2; x += between(b, 0.26, 0.44)) { lift(b, 0.035); giantTree(b, side * x, ground(x) + 0.03, between(b, 0.5, 0.82), pick(b, GREENS)); }
        for (let x = from + 0.2; x < b.wide + 0.2; x += between(b, 0.3, 0.5)) { lift(b, 0.03); palm(b, side * x, ground(x) + 0.03, between(b, 0.34, 0.5), -side * 0.12, "#4f9a4f"); }
        for (let x = from + 0.06; x < b.wide + 0.2; x += between(b, 0.09, 0.16)) { lift(b, 0.02, 0.2); bush(b, side * x, 0.075, between(b, 0.06, 0.11), pick(b, GREENS)); }
      }
      flat(b);
      if (b.wide > 0) { lift(b, 0.02, 0.22); rowBoat(b, 0.24, 0.12, 0.2, "#8a5a36"); }
      flat(b);
    },
  },
  {
    depth: 0.42, top: 1.1, body: 0.9, foot: "#2c6b41",
    paint(b) {
      const ground = (x: number) => 0.09 - aside(x, 0.25, 1.1) * 0.2 + waves(0.02, 6)(x);
      for (const [x, h] of [[-1.22, 0.86], [1.34, 0.74], [-2.1, 0.92], [2.2, 0.9], [3.1, 0.8], [-3.1, 0.8]] as const) { lift(b, 0.05); giantTree(b, x, ground(x) + 0.03, h, pick(b, GREENS)); }
      // A house on stilts
      const hx = 0.86, hy = ground(hx) + 0.02;
      for (const dx of [-0.13, 0, 0.13]) line(b, [[hx + dx, hy + 0.03], [hx + dx, hy - 0.13]], b.c("#7a5238"), 0.014);
      lift(b, 0.03);
      flatHouse(b, hx, hy - 0.1, 0.32, 0.13, "#c08a58");
      lift(b, 0.03);
      b.ctx.beginPath();
      b.ctx.moveTo(hx - 0.23, hy - 0.215);
      b.ctx.quadraticCurveTo(hx - 0.09, hy - 0.27, hx, hy - 0.4);
      b.ctx.quadraticCurveTo(hx + 0.09, hy - 0.27, hx + 0.23, hy - 0.215);
      b.ctx.closePath();
      b.ctx.fillStyle = b.c("#b99a58");
      b.ctx.fill();
      flat(b);
      for (let x = -b.wide; x < b.wide; x += between(b, 0.1, 0.18)) { const lead = aside(x, 0.2, 0.9); lift(b, 0.025, 0.22); bush(b, x, ground(x) + 0.05, 0.05 + lead * between(b, 0.04, 0.09), pick(b, GREENS)); }
      flat(b);
      sheet(b, across(b, (x) => ground(x) + 0.02), ["#4f9a52", "#2c6b41"], { shadow: 0.02 });
      for (let index = 0; index < b.wide * 26; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.05, 0.6), r = between(b, 0.03, 0.07), color = pick(b, GREENS); blob(b, x + 0.006, y + 0.008, r, r * 0.55, b.c(darker(color, 0.3)), -0.3); blob(b, x, y, r, r * 0.55, b.c(color), -0.3); }
    },
  },
  {
    depth: 0.78, top: 0.75, body: 0.7, foot: "#1f5338",
    paint(b) {
      const ground = (x: number) => 0.06 - aside(x, 0.25, 1.3) * 0.12;
      for (let x = -b.wide - 0.1; x < b.wide + 0.2; x += between(b, 0.2, 0.32)) for (const angle of [-2.5, -0.65, -2.0, -1.15, -1.57]) {
        const big = 0.18 + aside(x, 0.3, 1.2) * 0.3;
        lift(b, 0.03, 0.26);
        broadLeaf(b, x + Math.cos(angle) * 0.03, ground(x) + 0.06, big * between(b, 0.8, 1.15), angle + between(b, -0.2, 0.2), pick(b, ["#2f8a4c", "#3f9a52", "#26784a", "#58a84f"]));
      }
      flat(b);
      sheet(b, across(b, ground), ["#2f7a46", "#1f5338"], { shadow: 0.03, edge: 0.2 });
      for (const [x, color] of [[-1.0, "#f0642f"], [0.96, "#e8468f"], [-2, "#e8468f"], [2, "#f0a02f"]] as const) for (let petal = 0; petal < 5; petal++) blob(b, x + Math.cos(petal * 1.256) * 0.035, ground(x) - 0.1 + Math.sin(petal * 1.256) * 0.035, 0.034, 0.02, b.c(petal % 2 ? color : lighter(color, 0.2)), petal * 1.256);
    },
  },
];
