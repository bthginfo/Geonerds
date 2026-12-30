import { between, blob, flat, lift, lighter, line, pick, sheet } from "../paper";
import { dhow, pyramid } from "../landmarks";
import { bush, meadow, palm, reeds } from "../plants";
import { flatHouse } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

const CLAY = ["#e9c58d", "#f3dcb2", "#dcae76", "#f7ead0", "#e3b98a"];

/** A wide river through dry land: palms and fields along the banks, white sails, desert behind. */
export const river: Plan = (has) => [
  {
    depth: 0, top: 0.8, body: 0.07, foot: null,
    paint(b) {
      sheet(b, across(b, (x) => -aside(x, 0.5, 1.8) * 0.26 + waves(0.03, 2.6)(x) * aside(x, 0.25, 0.9)), ["#dcbfae", "#ead3b4"], { edge: 0.25, to: 0.03 });
      if (has("pyramids")) for (const [x, h] of [[0.06, 0.15], [-0.16, 0.27], [-0.5, 0.29], [2.1, 0.4]] as const) { lift(b, 0.02, 0.16); pyramid(b, x, 0.015, h); }
      flat(b);
      sheet(b, across(b, (x) => -0.004 - aside(x, 0.6, 1.6) * 0.05 + waves(0.008, 3)(x)), ["#f3d9a4", "#e9c98c"], { shadow: 0, to: 0.04 });
      // The far bank: a green strip with palms and houses
      const bank = (x: number) => 0.012 - aside(x, 0.4, 1.3) * 0.03 + waves(0.004, 5)(x);
      for (let x = -b.wide; x < b.wide; x += between(b, 0.06, 0.13)) if (Math.abs(x) > 0.36) { lift(b, 0.012, 0.18); flatHouse(b, x, bank(x) + 0.01, between(b, 0.07, 0.11), between(b, 0.05, 0.1), pick(b, CLAY), { rows: 1 }); }
      for (let x = -b.wide; x < b.wide; x += between(b, 0.07, 0.16)) { lift(b, 0.012, 0.18); palm(b, x, bank(x) + 0.016, between(b, 0.13, 0.2) * (0.7 + aside(x) * 0.5), between(b, -0.12, 0.12), "#6fa060"); }
      flat(b);
      sheet(b, across(b, bank), ["#a3bd74", "#87a860"], { shadow: 0, to: 0.06, edge: 0.2 });
    },
  },
  { depth: 0.045, top: 0.02, body: 1.6, foot: null, water: "#3f98b4", paint: ripples },
  {
    depth: 0.13, top: 0.62, body: 0.1, foot: null,
    paint(b) {
      for (const [x, y, h] of [[0.4, -0.05, 0.3], [-0.12, -0.09, 0.17], [2.05, 0.03, 0.44], [-2.1, 0.06, 0.42], [3.2, 0.05, 0.4]] as const) dhow(b, x, y, h);
    },
  },
  {
    depth: 0.42, top: 1.05, body: 0.9, foot: "#7fa350",
    paint(b) {
      const ground = (x: number) => 0.08 - aside(x, 0.3, 1.2) * 0.2 + waves(0.016, 5)(x);
      reeds(b, -0.5, 0.04, 0.1, 22, 0.16);
      for (const [x, h, lean] of [[-1.0, 0.74, 0.1], [-1.22, 0.9, -0.05], [-1.36, 0.66, -0.08], [1.36, 0.84, -0.08], [1.12, 0.66, 0.07]] as const) { lift(b, 0.04); palm(b, x, ground(x) + 0.03, h, lean, "#4f944a"); }
      for (let x = 1.75; x < b.wide; x += between(b, 0.3, 0.55)) for (const side of [-1, 1]) { lift(b, 0.04); palm(b, side * x, ground(x) + 0.03, between(b, 0.62, 0.9), between(b, -0.1, 0.1), "#4f944a"); }
      const town = (from: number, to: number) => { for (let x = from; x < to; x += between(b, 0.17, 0.23)) { lift(b, 0.035); flatHouse(b, x, ground(x) + 0.03, between(b, 0.18, 0.24), between(b, 0.14, 0.26), pick(b, CLAY), { arch: b.random() > 0.45, steps: b.random() > 0.5, rows: 1 }); } };
      town(0.78, 1.34);
      town(1.7, b.wide + 0.2);
      town(-b.wide, -1.6);
      for (const [x, r] of [[-0.86, 0.07], [0.66, 0.06], [1.3, 0.08], [-1.3, 0.08]] as const) { lift(b, 0.025, 0.22); bush(b, x, ground(x) + 0.03, r, "#5f9a4c"); }
      flat(b);
      sheet(b, across(b, ground), ["#a9c468", "#7fa350"], { shadow: 0.04 });
      // Narrow fields with channels of water between them
      for (let row = 0; row < 5; row++) line(b, across(b, (x) => ground(x) + 0.1 + row * 0.12 + waves(0.01, row)(x)), b.c(row % 2 ? "#8fd0d4" : "#94b558"), row % 2 ? 0.012 : 0.03, true);
      for (let index = 0; index < b.wide * 40; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + 0.05 + Math.floor(between(b, 0, 5)) * 0.12 + between(b, 0, 0.03); blob(b, x, y, 0.02, 0.012, b.c(pick(b, ["#6f9a48", "#8bb352", lighter("#a9c468", 0.2)]))); }
    },
  },
  {
    depth: 0.8, top: 0.35, body: 0.6, foot: "#4f7a3a",
    paint(b) {
      const ground = (x: number) => 0.03 - aside(x, 0.2, 1.5) * 0.12 + waves(0.02, 8)(x);
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.02, { blades: Math.round(b.wide * 70), flowers: Math.round(b.wide * 8), size: 0.15, green: "#6a9440" });
      sheet(b, across(b, ground), ["#6f9a45", "#4f7a3a"], { shadow: 0.03, edge: 0.25 });
    },
  },
];
