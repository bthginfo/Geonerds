import { between, blob, flat, lift, line, sheet, shape, type Brush } from "../paper";
import { gable, iceberg, peak, penguin, station } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

/** Ice at both ends of the world: the frozen plain of Antarctica with a station, or a northern bay full of icebergs. */
export const ice: Plan = (has) => {
  const plain = has("station");
  return [
    {
      depth: 0, top: 0.8, body: 0.06, foot: null,
      paint(b) {
        const color = "#a9c4e4";
        for (const [x, h, half] of [[-1.6, 0.42, 0.7], [1.5, 0.5, 0.75], [-1.0, 0.22, 0.4], [0.98, 0.26, 0.42], [-2.7, 0.46, 0.8], [2.7, 0.4, 0.8], [3.6, 0.5, 0.8], [-3.6, 0.4, 0.8]] as const) { lift(b, 0.03, 0.18); peak(b, x, 0.03, plain ? h * 0.7 : h, half, color, 0.62, x > 0 ? -0.1 : 0.12); }
        flat(b);
        sheet(b, across(b, (x) => 0.005 + waves(0.004, 2)(x) - aside(x, 0.7, 1.6) * 0.03), ["#e6f0fb", "#d5e5f6"], { shadow: 0, to: 0.06 });
      },
    },
    plain
      ? { depth: 0.03, top: 0.1, body: 1, foot: "#c3d8ef", paint: (b) => { sheet(b, across(b, (x) => waves(0.008, 4)(x)), ["#eef5fd", "#c9dcf1"], { shadow: 0 }); drifts(b, 0.05, 0.9, 26); } }
      : { depth: 0.02, top: 0.02, body: 1.6, foot: null, water: "#3f93bd", paint: ripples },
    {
      depth: 0.15, top: 0.7, body: 0.3, foot: null,
      paint(b) {
        if (plain) {
          const y = 0.06;
          for (let x = -b.wide; x < b.wide; x += 0.34) if (Math.abs(x) > 0.42) { line(b, [[x, y + 0.02], [x, y - 0.1]], b.c("#6b7592"), 0.008); shape(b, [[x, y - 0.1], [x + 0.06, y - 0.085], [x, y - 0.065]], b.c("#f0913a")); }
          lift(b, 0.03);
          gable(b, 1.2, y + 0.03, 0.2, 0.12, { wall: "#3f6fb0", roof: "#f4f8ff" }, 1, 2);
          flat(b);
          drifts(b, 0.05, 0.2, 10);
        } else {
          for (const [x, y, w, h] of [[-0.86, 0.05, 0.62, 0.42], [0.95, 0.08, 0.7, 0.36], [0.28, 0.02, 0.2, 0.1], [-2.1, 0.07, 0.8, 0.5], [2.2, 0.04, 0.7, 0.5], [3.3, 0.08, 0.8, 0.4], [-3.3, 0.08, 0.8, 0.4]] as const) { lift(b, 0.04); iceberg(b, x, y, w, h); }
          flat(b);
          for (let index = 0; index < b.wide * 8; index++) { const x = between(b, -b.wide, b.wide), y = between(b, 0.06, 0.26), w = between(b, 0.03, 0.08); shape(b, [[x - w, y], [x - w * 0.5, y - w * 0.4], [x + w * 0.7, y - w * 0.3], [x + w, y], [x, y + w * 0.2]], b.c("#eef6ff")); }
        }
      },
    },
    {
      depth: 0.45, top: 0.5, body: 0.9, foot: "#a9c4e4",
      paint(b) {
        const ground = (x: number) => 0.07 - aside(x, 0.3, 1.3) * 0.17 + waves(0.02, 6)(x);
        if (has("penguins")) for (const [x, h, way] of [[-0.98, 0.26, 1], [-1.12, 0.24, 1], [-0.8, 0.22, -1], [-1.27, 0.25, -1], [-1.9, 0.26, 1], [-2.05, 0.24, -1]] as const) { lift(b, 0.02, 0.24); penguin(b, x, ground(x) + 0.03, h, way); }
        if (plain) { lift(b, 0.04); station(b, 0.7, ground(0.7) + 0.05, 0.84); }
        else for (const [x, w, wall] of [[-1.08, 0.24, "#c2412f"], [-1.34, 0.22, "#2f7fc0"], [-1.95, 0.26, "#e2b33d"], [-2.4, 0.24, "#c2412f"], [2.2, 0.26, "#3f9a6a"]] as const) { lift(b, 0.03); gable(b, x, ground(x) + 0.03, w, 0.16, { wall, roof: "#59607a" }, 1, 2); }
        flat(b);
        if (plain) sheet(b, across(b, ground), ["#f6faff", "#a9c4e4"], { shadow: 0.05 });
        else sheet(b, across(b, ground), ["#c9cdb4", "#8f9c94"], { shadow: 0.05 });
        if (plain) drifts(b, 0.1, 0.7, 18);
        else for (let index = 0; index < b.wide * 16; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.04, 0.6), r = between(b, 0.02, 0.07); blob(b, x, y, r, r * 0.4, b.c(index % 3 ? "#b4bfa0" : "#f3f8ff")); }
      },
    },
    {
      depth: 0.8, top: 0.3, body: 0.6, foot: plain ? "#86a6d2" : "#6f8a86",
      paint(b) {
        const ground = (x: number) => 0.03 - aside(x, 0.2, 1.4) * 0.12 + waves(0.03, 8)(x);
        sheet(b, across(b, ground), plain ? ["#e3eefb", "#86a6d2"] : ["#a5b59a", "#6f8a86"], { shadow: 0.04 });
        if (plain) drifts(b, 0.1, 0.5, 14);
        // Arctic cotton grass
        else for (let index = 0; index < b.wide * 16; index++) { const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0, 0.3), h = between(b, 0.07, 0.13); line(b, [[x, y], [x + 0.012, y - h]], b.c("#6f9060"), 0.008); blob(b, x + 0.012, y - h, 0.022, 0.019, b.c("#ffffff")); }
      },
    },
  ];
};

/** Low waves the wind has cut into the snow. */
function drifts(b: Brush, from: number, to: number, count: number) {
  for (let index = 0; index < count * b.wide; index++) {
    const x = between(b, -b.wide, b.wide), y = between(b, from, to), w = between(b, 0.06, 0.2) * (0.6 + y);
    line(b, [[x - w, y], [x - w * 0.2, y - 0.012], [x + w, y + 0.002]], b.night ? "rgba(150,180,240,0.35)" : "rgba(140,172,216,0.45)", 0.008, true);
  }
}
