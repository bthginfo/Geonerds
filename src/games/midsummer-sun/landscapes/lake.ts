import { between, blob, darker, flat, lift, lighter, line, shape, sheet } from "../paper";
import { birch, meadow, reeds, spruce } from "../plants";
import { bonfire, cottage, gable, maypole, rowBoat } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

/** A lake in the north: forest on the far shore, red cottages, birches, a meadow in bloom. */
export const lake: Plan = (has) => [
  {
    depth: 0, top: 0.5, body: 0.3, foot: null,
    paint(b) {
      const back = waves(0.05, 1.3), front = waves(0.03, 4.1);
      sheet(b, across(b, (x) => -0.06 - aside(x) * 0.2 + back(x)), ["#8fb9c4", "#a5cbd0"], { edge: 0.25, to: 0.02 });
      const ground = (x: number) => -0.025 - aside(x) * 0.09 + front(x);
      lift(b, 0.03, 0.2);
      for (let x = -b.wide; x < b.wide; x += between(b, 0.035, 0.07)) spruce(b, x, ground(x) + 0.03, between(b, 0.07, 0.12) + aside(x) * 0.09, "#5f9a8a");
      flat(b);
      sheet(b, across(b, ground), ["#6aa48c", "#7cb497"], { edge: 0.2, shadow: 0, to: 0.02 });
    },
  },
  {
    depth: 0.02, top: 0.02, body: 1.6, foot: null, water: "#4f9fd2",
    paint: ripples,
  },
  {
    depth: 0.15, top: 0.62, body: 0.3, foot: null,
    paint(b) {
      // An islet on the left
      shape(b, [[-1.02, 0.045], [-0.62, 0.045], [-0.7, 0.075], [-0.94, 0.075]], b.night ? "rgba(20,30,90,0.25)" : "rgba(40,90,130,0.2)");
      lift(b, 0.04);
      sheet(b, [[-1.02, 0.04], [-0.94, -0.01], [-0.8, -0.028], [-0.68, -0.005], [-0.62, 0.04]], ["#8fae7c", "#7a9a70"], { shadow: 0.02, to: 0.045 });
      lift(b, 0.03);
      spruce(b, -0.9, 0.005, 0.2, "#3f7f5e");
      spruce(b, -0.76, 0, 0.26, "#377556");
      spruce(b, -0.83, 0.012, 0.16, "#4a8a64");
      flat(b);
      // The headland on the right with a cottage and its boat house
      const ground = (x: number) => 0.05 - Math.min(1, Math.max(0, (x - 0.42) / 0.5)) * 0.13 + waves(0.012, 2)(x);
      const points: [number, number][] = [];
      for (let x = 0.4; x <= b.wide + 0.2; x += 0.1) points.push([x, ground(x)]);
      for (let x = 1.5; x < b.wide; x += between(b, 0.1, 0.2)) { lift(b, 0.03); spruce(b, x, ground(x) + 0.03, between(b, 0.3, 0.52), "#33704f"); }
      lift(b, 0.03);
      spruce(b, 1.2, ground(1.2) + 0.02, 0.44, "#33704f");
      spruce(b, 1.36, ground(1.3) + 0.03, 0.36, "#3b7c58");
      flat(b);
      sheet(b, points, ["#96bd6b", "#7fa85d"], { shadow: 0.02, to: 0.07 });
      lift(b, 0.035);
      cottage(b, 0.98, ground(0.98) + 0.012, 0.31, { wall: "#c2412f", roof: "#59607a" });
      lift(b, 0.03);
      birch(b, 0.76, ground(0.76) + 0.015, 0.36);
      lift(b, 0.03);
      gable(b, 0.6, 0.052, 0.13, 0.085, { wall: "#c2412f", roof: "#59607a" }, 1, 1);
      line(b, [[0.5, 0.06], [0.3, 0.06]], b.c("#a98d6f"), 0.014);
      for (const x of [0.32, 0.41, 0.5]) line(b, [[x, 0.06], [x, 0.09]], b.c("#7c644d"), 0.01);
      lift(b, 0.02, 0.2);
      rowBoat(b, 0.22, 0.1, 0.15, "#3d6fb5");
      flat(b);
    },
  },
  {
    depth: 0.4, top: 1.2, body: 1.1, foot: "#5b9a49",
    paint(b) {
      const ground = (x: number) => 0.06 - aside(x, 0.3, 1.2) * (x < 0 ? 0.24 : 0.12) + waves(0.02, 5)(x);
      reeds(b, 0.12, 0.62, 0.07, 18, 0.17);
      for (let x = -1.7; x > -b.wide; x -= between(b, 0.22, 0.4)) { lift(b, 0.04); birch(b, x, ground(x) + 0.02, between(b, 0.6, 0.85)); }
      for (let x = 1.75; x < b.wide; x += between(b, 0.26, 0.5)) { lift(b, 0.04); birch(b, x, ground(x) + 0.02, between(b, 0.55, 0.8), "#7dbb58"); }
      lift(b, 0.045);
      if (b.wide > 1.9) cottage(b, 2.35, ground(2.35) + 0.02, 0.62, { wall: "#e2b33d", roof: "#5b5f74" });
      if (b.wide > 1.9) { lift(b, 0.045); cottage(b, -2.2, ground(-2.2) + 0.02, 0.6, { wall: "#c2412f", roof: "#59607a" }); }
      lift(b, 0.04);
      birch(b, -1.16, ground(-1.16) + 0.02, 0.66);
      birch(b, 1.2, ground(1.2) + 0.03, 0.5, "#7dbb58");
      flat(b);
      sheet(b, across(b, ground), ["#93c765", "#5b9a49"], { shadow: 0.05 });
      if (has("maypole")) { lift(b, 0.035); maypole(b, -0.74, ground(-0.74) + 0.04, 0.62); flat(b); }
      if (has("bonfire")) bonfire(b, -0.72, ground(-0.72) + 0.03, 0.26);
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.03, { blades: Math.round(b.wide * 34), flowers: Math.round(b.wide * 12), size: 0.06, green: "#6fae52" });
    },
  },
  {
    depth: 0.8, top: 0.35, body: 0.7, foot: "#2f6f3c",
    paint(b) {
      const ground = (x: number) => 0.02 - aside(x, 0.2, 1.4) * 0.12 + waves(0.02, 8)(x);
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.02, { blades: Math.round(b.wide * 60), flowers: Math.round(b.wide * 15), size: 0.15, green: "#3f8a43" });
      sheet(b, across(b, ground), ["#4c9548", "#2f6f3c"], { shadow: 0.03, edge: 0.25 });
      for (let index = 0; index < b.wide * 14; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.05, 0.5); blob(b, x, y, 0.018, 0.012, b.c(index % 3 ? lighter("#4c9548", 0.12) : darker("#4c9548", 0.1))); }
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.14, { blades: Math.round(b.wide * 40), flowers: Math.round(b.wide * 9), size: 0.17, green: "#3a8040" });
    },
  },
];
