import { between, blob, darker, flat, lift, lighter, shape, sheet, type Brush } from "../paper";
import { birch, meadow, spruce } from "../plants";
import { gable, lighthouse, peak, rowBoat } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

/** Steep mountains that fall into the sea, wooden cabins at the water, a lighthouse. */
export const fjord: Plan = (has) => [
  {
    depth: 0, top: 1.15, body: 0.04, foot: null,
    paint(b) {
      const row = (list: readonly (readonly [number, number, number, string])[]) => { for (const [x, h, half, color] of list) { lift(b, 0.04, 0.2); peak(b, x, 0.03, h, half, color, h > 0.5 ? 0.42 : 0.3, x > 0 ? -0.1 : 0.14); } flat(b); };
      const wings: [number, number, number, string][] = [];
      for (let x = 1.9; x < b.wide + 0.8; x += 0.62) wings.push([x, between(b, 0.55, 0.95), between(b, 0.55, 0.75), "#a5bfdd"], [-x - 0.1, between(b, 0.55, 0.95), between(b, 0.55, 0.75), "#a5bfdd"]);
      row(wings);
      row([[-0.2, 0.09, 0.55, "#bccfe6"], [0.42, 0.12, 0.5, "#bccfe6"], [-1.5, 0.82, 0.68, "#a5bfdd"], [1.55, 0.74, 0.66, "#a5bfdd"], [-0.98, 0.62, 0.42, "#9ab6d7"], [1.05, 0.56, 0.42, "#9ab6d7"]]);
    },
  },
  { depth: 0.02, top: 0.02, body: 1.6, foot: null, water: "#3f8fbf", paint: ripples },
  {
    depth: 0.1, top: 1.3, body: 0.1, foot: null,
    paint(b) {
      slope(b, -1, 0.92, "#5c8fa3", has("snow"));
      slope(b, 1, 0.74, "#66988f", has("snow"));
    },
  },
  {
    depth: 0.27, top: 0.6, body: 0.2, foot: null,
    paint(b) {
      // A skerry with the lighthouse
      lift(b, 0.03);
      sheet(b, [[-0.96, 0.06], [-0.86, 0], [-0.7, -0.03], [-0.56, 0.01], [-0.48, 0.06]], ["#8a94a8", "#6f7a92"], { soft: false, shadow: 0.02, to: 0.07 });
      lift(b, 0.025);
      lighthouse(b, -0.7, -0.01, 0.32);
      flat(b);
      // Cabins on the other shore
      const ground = (x: number) => 0.05 - Math.min(1, Math.max(0, (x - 0.45) / 0.45)) * 0.1;
      const points: [number, number][] = [];
      for (let x = 0.44; x <= b.wide + 0.2; x += 0.09) points.push([x, ground(x) + waves(0.012, 3)(x)]);
      for (let x = 1.55; x < b.wide; x += between(b, 0.16, 0.34)) { lift(b, 0.03); spruce(b, x, ground(x) + 0.03, between(b, 0.28, 0.46), "#33704f"); }
      flat(b);
      sheet(b, points, ["#8d9ab0", "#76849c"], { shadow: 0.02, to: 0.12 });
      ([[0.66, 0.15, 0.1, "#c2412f"], [0.86, 0.17, 0.12, "#e2b33d"], [1.07, 0.16, 0.11, "#c2412f"], [1.28, 0.17, 0.12, "#f4f1e8"]] as const).forEach(([x, w, h, wall]) => { lift(b, 0.03); gable(b, x, ground(x) + 0.03, w, h, { wall, roof: "#59607a" }, 1, 2); });
      for (let x = 1.7; x < b.wide - 0.2; x += 0.5) { lift(b, 0.03); gable(b, x, ground(x) + 0.03, 0.18, 0.13, { wall: x % 1 > 0.5 ? "#c2412f" : "#e2b33d", roof: "#59607a" }, 1, 2); }
      lift(b, 0.02, 0.2);
      rowBoat(b, 0.36, 0.13, 0.17, "#3d6fb5");
      flat(b);
    },
  },
  {
    depth: 0.5, top: 0.9, body: 1, foot: "#4d8a55",
    paint(b) {
      const ground = (x: number) => 0.07 - aside(x, 0.35, 1.3) * (x < 0 ? 0.16 : 0.24) + waves(0.025, 6)(x);
      for (let x = 1.5; x < b.wide; x += between(b, 0.24, 0.46)) { lift(b, 0.04); if (b.random() > 0.35) spruce(b, x, ground(x) + 0.03, between(b, 0.42, 0.66), "#2f7150"); else birch(b, x, ground(x) + 0.03, between(b, 0.42, 0.56)); }
      for (let x = -1.62; x > -b.wide; x -= between(b, 0.26, 0.5)) { lift(b, 0.04); if (b.random() > 0.35) spruce(b, x, ground(x) + 0.03, between(b, 0.42, 0.66), "#2f7150"); else birch(b, x, ground(x) + 0.03, between(b, 0.42, 0.56)); }
      lift(b, 0.04);
      spruce(b, 1.18, ground(1.18) + 0.03, 0.5, "#2f7150");
      spruce(b, 1.32, ground(1.32) + 0.03, 0.38, "#3b7c58");
      spruce(b, -1.24, ground(-1.24) + 0.03, 0.4, "#3b7c58");
      flat(b);
      sheet(b, across(b, ground), ["#86b872", "#4d8a55"], { shadow: 0.05 });
      for (let index = 0; index < b.wide * 7; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.04, 0.5), r = between(b, 0.02, 0.05); blob(b, x + 0.006, y + 0.008, r * 1.1, r * 0.62, b.c(darker("#6b9a68", 0.2))); blob(b, x, y, r, r * 0.6, b.c("#a9b3c2")); }
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.03, { blades: Math.round(b.wide * 36), flowers: Math.round(b.wide * 8), size: 0.06, green: "#6da366" });
    },
  },
  {
    depth: 0.82, top: 0.3, body: 0.6, foot: "#2c6547",
    paint(b) {
      const ground = (x: number) => 0.03 - aside(x, 0.2, 1.5) * 0.12 + waves(0.025, 9)(x);
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.02, { blades: Math.round(b.wide * 60), flowers: Math.round(b.wide * 12), size: 0.14, green: "#3b8150" });
      sheet(b, across(b, ground), ["#468f58", "#2c6547"], { shadow: 0.03, edge: 0.25 });
    },
  },
];

/** One wall of the fjord: rock, a green foot, snow in the gullies and a waterfall. */
function slope(b: Brush, side: 1 | -1, high: number, color: string, snow: boolean) {
  const at = (x: number, y: number) => [side * x, y] as const, far = b.wide + 0.3;
  lift(b, 0.06);
  shape(b, [at(0.5, 0.06), at(0.62, -0.05), at(0.74, -0.12), at(0.86, -high * 0.36), at(1.02, -high * 0.5), at(1.16, -high * 0.82), at(1.34, -high), at(1.6, -high * 0.86), at(1.95, -high * 1.16), at(2.4, -high * 0.9), at(2.9, -high * 1.22), at(far + 1, -high), at(far + 1, 0.06)], b.c(side < 0 ? lighter(color, 0.06) : color));
  flat(b);
  // Faces turned away from the light
  const shade = b.c(side < 0 ? darker(color, 0.12) : darker(color, 0.16));
  shape(b, [at(1.34, -high), at(1.6, -high * 0.86), at(1.72, -high * 0.5), at(1.5, 0.06), at(1.24, 0.06), at(1.38, -high * 0.4), at(1.28, -high * 0.66)], shade);
  shape(b, [at(0.86, -high * 0.36), at(1.02, -high * 0.5), at(1.06, -high * 0.24), at(0.94, 0.06), at(0.8, 0.06)], shade);
  shape(b, [at(1.95, -high * 1.16), at(2.4, -high * 0.9), at(2.36, -high * 0.4), at(2.2, 0.06), at(1.98, 0.06), at(2.06, -high * 0.5)], shade);
  // The green foot
  shape(b, [at(0.5, 0.06), at(0.62, -0.05), at(0.74, -0.12), at(0.95, -0.14), at(1.2, -0.22), at(1.6, -0.18), at(2.1, -0.26), at(far + 1, -0.2), at(far + 1, 0.06)], b.c("#7fae7c"));
  if (snow || high > 0.8) {
    shape(b, [at(1.34, -high), at(1.24, -high * 0.9), at(1.28, -high * 0.76), at(1.35, -high * 0.86), at(1.43, -high * 0.72), at(1.5, -high * 0.9)], b.c("#eef5ff"));
    shape(b, [at(1.95, -high * 1.16), at(1.82, -high * 1.02), at(1.86, -high * 0.84), at(1.97, -high * 0.98), at(2.08, -high * 0.8), at(2.18, -high * 1.02)], b.c("#eef5ff"));
  }
  if (side < 0) shape(b, [at(1.13, -high * 0.7), at(1.155, -high * 0.7), at(1.17, -0.16), at(1.12, -0.16)], b.c("#f3faff"));
}
