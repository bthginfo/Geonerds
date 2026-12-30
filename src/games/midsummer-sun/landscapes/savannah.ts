import { between, blob, darker, flat, lift, lighter, line, pick, sheet, shape } from "../paper";
import { acacia, bush } from "../plants";
import { giraffe } from "../props";
import { across, aside, waves, type Plan } from "./kit";

/** Golden grass to the horizon, blue hills, umbrella thorns. */
export const savannah: Plan = (has) => [
  {
    depth: 0, top: 0.6, body: 0.2, foot: "#e8cf80",
    paint(b) {
      sheet(b, across(b, (x) => -aside(x, 0.35, 1.7) * 0.3 + waves(0.035, 1.2)(x) * aside(x, 0.1, 0.9)), ["#a4bddb", "#c2d2e2"], { edge: 0.25, to: 0.03 });
      sheet(b, across(b, (x) => -0.01 - aside(x, 0.6, 1.8) * 0.13 + waves(0.02, 4)(x)), ["#b7c3a4", "#cfcf9c"], { edge: 0.2, to: 0.03 });
      for (let x = -b.wide; x < b.wide; x += between(b, 0.12, 0.3)) { lift(b, 0.015, 0.18); acacia(b, x, 0.012, between(b, 0.07, 0.13), "#8fa368"); }
      flat(b);
      sheet(b, across(b, (x) => 0.004 + waves(0.004, 2)(x)), ["#e3cf8a", "#e8cf80"], { shadow: 0 });
    },
  },
  {
    depth: 0.13, top: 0.7, body: 0.8, foot: "#dcb95f",
    paint(b) {
      const ground = (x: number) => 0.03 - aside(x, 0.4, 1.3) * 0.06 + waves(0.012, 3)(x);
      for (const [x, h] of [[0.98, 0.46], [-0.92, 0.36], [1.75, 0.5], [-2, 0.44], [2.7, 0.4], [-2.9, 0.46]] as const) { lift(b, 0.03); acacia(b, x, ground(x) + 0.02, h); }
      if (has("giraffes")) { lift(b, 0.025, 0.24); giraffe(b, 0.66, ground(0.66) + 0.03, 0.36, -1); lift(b, 0.025, 0.24); giraffe(b, 1.32, ground(1.32) + 0.03, 0.3, -1); }
      flat(b);
      sheet(b, across(b, ground), ["#edd68c", "#dcb95f"], { shadow: 0.02 });
      for (let index = 0; index < b.wide * 26; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.03, 0.5), w = between(b, 0.03, 0.09); line(b, [[x, y], [x + w, y - 0.004]], b.c(pick(b, ["#f7e6ab", "#cda94f", "#c4a24a"])), 0.007); }
    },
  },
  {
    depth: 0.4, top: 1.05, body: 0.9, foot: "#b98f3f",
    paint(b) {
      const ground = (x: number) => 0.07 - aside(x, 0.35, 1.3) * 0.17 + waves(0.018, 7)(x);
      for (const [x, h] of [[-1.2, 0.78], [1.3, 0.56], [-2.35, 0.84], [2.3, 0.8], [3.2, 0.7], [-3.3, 0.7]] as const) { lift(b, 0.045); acacia(b, x, ground(x) + 0.03, h, "#6f9142"); }
      for (let x = -b.wide; x < b.wide; x += between(b, 0.3, 0.7)) if (Math.abs(x) > 0.55) { lift(b, 0.025, 0.2); bush(b, x, ground(x) + 0.03, between(b, 0.05, 0.1), "#8f9a4c"); }
      lift(b, 0.03);
      shape(b, [[-0.72, 0.1], [-0.68, -0.05], [-0.65, -0.11], [-0.62, -0.17], [-0.585, -0.1], [-0.55, -0.03], [-0.51, 0.1]], b.c("#b9744c"));
      flat(b);
      shape(b, [[-0.62, -0.17], [-0.585, -0.1], [-0.55, -0.03], [-0.51, 0.1], [-0.62, 0.1]], b.c(darker("#b9744c", 0.16)));
      sheet(b, across(b, ground), ["#dfbd62", "#b98f3f"], { shadow: 0.04 });
      grass(b, ground, 0.09, 40, "#cfa94c");
    },
  },
  {
    depth: 0.76, top: 0.4, body: 0.7, foot: "#7d6a30",
    paint(b) {
      const ground = (x: number) => 0.03 - aside(x, 0.2, 1.4) * 0.12 + waves(0.02, 5)(x);
      grass(b, ground, 0.24, 80, "#b98f3a");
      sheet(b, across(b, ground), ["#a98a3c", "#7d6a30"], { shadow: 0.03, edge: 0.25 });
      grass(b, (x) => ground(x) + 0.17, 0.26, 54, "#96762f");
    },
  },
];

function grass(b: Parameters<typeof line>[0], ground: (x: number) => number, h: number, density: number, color: string) {
  for (let index = 0; index < b.wide * density; index++) {
    const x = between(b, -b.wide, b.wide), y = ground(x) + 0.02, high = h * between(b, 0.55, 1.2), lean = between(b, 0.05, 0.4) * high;
    line(b, [[x, y], [x + lean * 0.3, y - high * 0.6], [x + lean, y - high]], b.c(pick(b, [color, lighter(color, 0.22), darker(color, 0.1)])), h * 0.045, true);
    if (index % 5 === 0) blob(b, x + lean, y - high, h * 0.03, h * 0.09, b.c(lighter(color, 0.35)), 0.4);
  }
}
