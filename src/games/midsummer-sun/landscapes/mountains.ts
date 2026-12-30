import { between, blob, darker, flat, lift, lighter, line, pick, sheet } from "../paper";
import { bush, meadow, poplar, roundTree } from "../plants";
import { flatHouse, peak } from "../props";
import { yurt } from "../landmarks";
import { across, aside, waves, type Plan } from "./kit";

/** Greens after the rain, or the pale gold of dry hills. */
const MEADOWS = {
  haze: ["#b3cbb0", "#a9c49a"], back: ["#a9c49a", "#9bbd7c"], steps: [["#9dc06c", "#84ad5d"], ["#b5cf7a", "#9dbb64"]], near: ["#8dbb62", "#4f8a4c"], front: ["#4c9150", "#2f6844"],
  path: "#7dac58", scrub: ["#7fae7c", "#6f9f72"], blade: "#458a4c", bush: "#4c8a4c", stone: "#6b9a68", walls: ["#e9cfa4", "#d9a074", "#f5e6cc", "#c98a66", "#efd9b4"],
} as const;
const DRY = {
  haze: ["#dccdb0", "#d3c29a"], back: ["#d3c29a", "#c8b482"], steps: [["#cdb87c", "#b8a068"], ["#dccb92", "#c6b076"]], near: ["#c3b06c", "#8f8a4c"], front: ["#8b9350", "#5a6b3c"],
  path: "#b09c5c", scrub: ["#8f9f68", "#a3a870"], blade: "#7f8c48", bush: "#75894a", stone: "#a3935c", walls: ["#f6ecd8", "#ead8b4", "#dfc596", "#fbf4e6", "#d9b688"],
} as const;

/** A city or a valley high up: peaks, terraces on the slope, stone houses. */
export const mountains: Plan = (has) => {
  const snow = has("snow"), dry = has("dry"), tents = has("yurts"), rock = snow ? "#8fa8cb" : dry ? "#c2a991" : "#9db0a8", tone = dry ? DRY : MEADOWS;
  return [
    {
      depth: 0, top: 1.3, body: 0.05, foot: tone.haze[1],
      paint(b) {
        const row = (list: readonly (readonly [number, number, number, string, number])[]) => { for (const [x, h, half, color, cap] of list) { lift(b, 0.04, 0.2); peak(b, x, 0.03, h, half, color, cap, x > 0 ? -0.12 : 0.16); } flat(b); };
        const far = lighter(rock, 0.3), sides: [number, number, number, string, number][] = [];
        for (let x = 2.2; x < b.wide + 0.8; x += 0.7) sides.push([x, between(b, 0.5, 0.9), between(b, 0.6, 0.85), rock, snow ? 0.44 : 0], [-x - 0.1, between(b, 0.5, 0.9), between(b, 0.6, 0.85), rock, snow ? 0.44 : 0]);
        row([[-0.45, 0.16, 0.6, far, snow ? 0.4 : 0], [0.35, 0.14, 0.62, far, snow ? 0.4 : 0], [0.8, 0.3, 0.5, far, snow ? 0.42 : 0], ...sides]);
        row([[-1.62, 0.92, 0.8, rock, snow ? 0.46 : 0], [1.7, 0.84, 0.76, rock, snow ? 0.46 : 0], [-1.02, 0.62, 0.52, rock, snow ? 0.42 : 0], [1.14, 0.52, 0.46, rock, snow ? 0.4 : 0]]);
        sheet(b, across(b, () => 0.02, 0.6), tone.haze, { shadow: 0, edge: 0 });
      },
    },
    {
      depth: 0.03, top: 0.5, body: 0.6, foot: tone.back[1],
      paint(b) {
        sheet(b, across(b, (x) => -0.005 - aside(x, 0.4, 1.4) * 0.2 + waves(0.025, 3)(x) * aside(x, 0.1, 0.8)), tone.back, { shadow: 0.04 });
        for (let index = 0; index < b.wide * 14; index++) { const x = between(b, -b.wide, b.wide); if (Math.abs(x) > 0.4) blob(b, x, 0.02 - aside(x, 0.4, 1.4) * between(b, 0.02, 0.17), between(b, 0.015, 0.035), between(b, 0.012, 0.024), b.c(pick(b, tone.scrub))); }
      },
    },
    {
      depth: 0.16, top: 0.75, body: 0.7, foot: tone.steps[1][1],
      paint(b) {
        // Terraces: each step a sheet of its own
        for (let step = 0; step < 4; step++) {
          const rise = (x: number) => 0.05 + step * 0.055 - aside(x, 0.35 + step * 0.05, 1.5) * (0.34 - step * 0.06) + waves(0.012, step + 2)(x);
          // On dry hills the town climbs all the slopes, on the steppe there are only tents.
          if (tents ? step === 3 : dry || step === 1 || step === 3) for (let x = -b.wide; x < b.wide; x += tents ? between(b, 0.3, 0.6) : between(b, 0.13, 0.24)) if (Math.abs(x) > (dry ? 0.5 : 0.6) && b.random() > 0.25) { lift(b, 0.025); if (tents) yurt(b, x, rise(x) + 0.02, between(b, 0.14, 0.2)); else flatHouse(b, x, rise(x) + 0.02, between(b, 0.1, 0.16), between(b, 0.08, 0.15), pick(b, tone.walls)); }
          flat(b);
          sheet(b, across(b, rise), tone.steps[step % 2], { shadow: 0.025, edge: 0.5 });
        }
      },
    },
    {
      depth: 0.46, top: 0.95, body: 0.9, foot: tone.near[1],
      paint(b) {
        const ground = (x: number) => 0.06 - aside(x, 0.3, 1.3) * 0.16 + waves(0.02, 5)(x);
        for (const [x, h] of [[-1.24, 0.62], [-1.08, 0.5], [1.26, 0.58], [1.42, 0.44]] as const) { lift(b, 0.04); poplar(b, x, ground(x) + 0.03, h, "#4c8a5e"); }
        for (let x = 1.8; x < b.wide; x += between(b, 0.3, 0.6)) for (const side of [-1, 1]) { lift(b, 0.04); if (b.random() > 0.5) poplar(b, side * x, ground(x) + 0.03, between(b, 0.5, 0.8), "#4c8a5e"); else roundTree(b, side * x, ground(x) + 0.03, between(b, 0.4, 0.6)); }
        if (tents) for (const [x, w] of [[0.76, 0.36], [1.1, 0.3]] as const) { lift(b, 0.035); yurt(b, x, ground(x) + 0.04, w); }
        else {
          lift(b, 0.035);
          flatHouse(b, 0.86, ground(0.86) + 0.03, 0.26, 0.17, tone.walls[2], { rows: 1, arch: dry });
          lift(b, 0.035);
          flatHouse(b, 1.06, ground(1.06) + 0.03, 0.2, 0.24, tone.walls[1], { rows: 2, arch: dry });
        }
        flat(b);
        sheet(b, across(b, ground), tone.near, { shadow: 0.04 });
        for (let index = 0; index < b.wide * 6; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.06, 0.5), r = between(b, 0.02, 0.05); blob(b, x + 0.006, y + 0.008, r * 1.1, r * 0.62, b.c(darker(tone.stone, 0.2))); blob(b, x, y, r, r * 0.6, b.c("#b7bcc2")); }
        for (let row = 0; row < 3; row++) line(b, across(b, (x) => ground(x) + 0.12 + row * 0.13 + waves(0.015, row)(x)), b.c(tone.path), 0.008, true);
      },
    },
    {
      depth: 0.8, top: 0.3, body: 0.6, foot: tone.front[1],
      paint(b) {
        const ground = (x: number) => 0.03 - aside(x, 0.2, 1.5) * 0.12 + waves(0.025, 9)(x);
        meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.02, { blades: Math.round(b.wide * 60), flowers: Math.round(b.wide * 10), size: 0.14, green: tone.blade });
        for (let x = -b.wide; x < b.wide; x += between(b, 0.35, 0.7)) if (Math.abs(x) > 0.5) { lift(b, 0.025, 0.2); bush(b, x, ground(x) + 0.03, between(b, 0.06, 0.11), tone.bush); }
        flat(b);
        sheet(b, across(b, ground), tone.front, { shadow: 0.03, edge: 0.25 });
      },
    },
  ];
};
