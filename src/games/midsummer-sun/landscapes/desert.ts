import { between, blob, darker, flat, lift, lighter, line, pick, sheet, shape, type Brush } from "../paper";
import { palm, roundTree } from "../plants";
import { flatHouse } from "../props";
import { across, aside, waves, type Plan } from "./kit";

/** Dunes with a sharp crest. With "palms" an oasis of clay houses lies between them, with "red" it is the heart of Australia. */
export const desert: Plan = (has) => {
  const red = has("red"), oasis = has("palms");
  const sand = red ? { far: "#d9907a", mesa: "#c8694e", a: "#e08a5c", b: "#cf6b41", c: "#b9532f", shade: "#a8482c" } : { far: "#d9b7b4", mesa: "#cfa08c", a: "#f3cf93", b: "#e8b46e", c: "#d99a55", shade: "#c08448" };
  return [
    {
      depth: 0, top: 0.6, body: 0.2, foot: sand.a,
      paint(b) {
        const table = (x: number, w: number, h: number, color: string) => {
          lift(b, 0.03, 0.18);
          shape(b, [[x - w * 0.62, 0.04], [x - w * 0.47, -h * 0.5], [x - w * 0.42, -h], [x + w * 0.4, -h], [x + w * 0.46, -h * 0.5], [x + w * 0.62, 0.04]], b.c(color));
          flat(b);
          shape(b, [[x + w * 0.12, -h], [x + w * 0.4, -h], [x + w * 0.46, -h * 0.5], [x + w * 0.62, 0.04], [x + w * 0.2, 0.04], [x + w * 0.16, -h * 0.5]], b.c(darker(color, 0.12)));
          for (const y of [0.28, 0.44]) line(b, [[x - w * 0.45, -h * (1 - y)], [x + w * 0.44, -h * (1 - y)]], b.c(darker(color, 0.08)), 0.008);
        };
        table(-1.02, 0.52, 0.26, sand.far);
        table(1.1, 0.62, 0.34, sand.far);
        table(-1.75, 0.6, 0.42, sand.mesa);
        table(1.95, 0.5, 0.28, sand.mesa);
        for (let x = 2.7; x < b.wide + 0.4; x += 0.8) { table(x, between(b, 0.5, 0.8), between(b, 0.24, 0.44), sand.far); table(-x - 0.1, between(b, 0.5, 0.8), between(b, 0.24, 0.44), sand.mesa); }
        sheet(b, across(b, (x) => -0.012 - aside(x) * 0.05 + waves(0.018, 3)(x)), [lighter(sand.a, 0.2), sand.a], { shadow: 0.02 });
      },
    },
    {
      depth: 0.1, top: 0.4, body: 0.7, foot: sand.a,
      paint(b) {
        dune(b, -0.95, -0.24, 0.9, 1.2, sand.a, darker(sand.a, 0.1));
        dune(b, 1.2, -0.2, 1, 1.1, sand.a, darker(sand.a, 0.1));
        for (let x = 2.8; x < b.wide + 1; x += 1.3) { dune(b, x, -0.26, 1, 1, sand.a, darker(sand.a, 0.1)); dune(b, -x, -0.22, 1, 1, sand.a, darker(sand.a, 0.1)); }
        sheet(b, across(b, (x) => 0.05 + waves(0.02, 1)(x)), [sand.a, sand.b], { shadow: 0.03 });
      },
    },
    {
      depth: 0.3, top: 0.95, body: 0.8, foot: sand.b,
      paint(b) {
        const ground = (x: number) => 0.05 - aside(x, 0.3, 1.2) * 0.12 + waves(0.015, 6)(x);
        if (oasis) {
          const town = (from: number, to: number) => { for (let x = from; x < to; x += between(b, 0.13, 0.19)) { lift(b, 0.03); flatHouse(b, x, ground(x) + 0.03, between(b, 0.14, 0.2), between(b, 0.1, 0.19), pick(b, ["#e9c58d", "#f3dcb2", "#dcae76", "#f7ead0"]), { arch: b.random() > 0.5, steps: b.random() > 0.6 }); } };
          const grove = (from: number, to: number, step: number) => { for (let x = from; x < to; x += step * between(b, 0.7, 1.3)) { lift(b, 0.035); palm(b, x, ground(x) + 0.04, between(b, 0.42, 0.62), between(b, -0.1, 0.1), "#5a9a4c"); } };
          grove(-1.36, -0.7, 0.17);
          town(0.66, 1.36);
          grove(1.02, 1.5, 0.24);
          town(-b.wide, -1.6);
          town(1.6, b.wide + 0.2);
          grove(-b.wide, -1.5, 0.42);
          grove(1.7, b.wide, 0.46);
        } else if (red) {
          for (const [x, h] of [[-1.06, 0.6], [1.22, 0.5], [-2.2, 0.66], [2.1, 0.58], [3, 0.5], [-3, 0.5]] as const) { lift(b, 0.04); ghostGum(b, x, ground(x) + 0.03, h); }
        }
        flat(b);
        sheet(b, across(b, ground), [lighter(sand.b, 0.1), sand.b], { shadow: 0.03 });
        if (oasis) {
          blob(b, -0.86, 0.15, 0.34, 0.05, b.c("#5f9f58"));
          blob(b, -0.86, 0.155, 0.29, 0.038, b.c("#4fb0c4"));
          line(b, [[-1.02, 0.15], [-0.86, 0.15]], b.c("#c9eef2"), 0.008);
        }
        ripplesOfSand(b, ground, sand.shade);
        if (red) for (let index = 0; index < b.wide * 9; index++) { const x = between(b, -b.wide, b.wide); tussock(b, x, ground(x) + between(b, 0.05, 0.5), between(b, 0.05, 0.09)); }
      },
    },
    {
      depth: 0.62, top: 0.5, body: 0.9, foot: sand.c,
      paint(b) {
        dune(b, 1.05, -0.16, 1.5, 1.3, sand.b, sand.c);
        dune(b, -1.3, -0.12, 1.5, 1.2, sand.b, sand.c);
        for (let x = 3; x < b.wide + 1; x += 1.7) { dune(b, x, -0.18, 1.4, 1.2, sand.b, sand.c); dune(b, -x - 0.2, -0.16, 1.4, 1.2, sand.b, sand.c); }
        const ground = (x: number) => 0.13 + waves(0.03, 2)(x);
        sheet(b, across(b, ground), [sand.b, sand.c], { shadow: 0.03 });
        ripplesOfSand(b, ground, sand.shade);
        for (let index = 0; index < b.wide * 5; index++) { const x = between(b, -b.wide, b.wide); tussock(b, x, ground(x) + between(b, 0.03, 0.4), between(b, 0.07, 0.12)); }
      },
    },
  ];
};

/** A dune seen across the wind: one face in the light, one in the shade, a sharp crest between them. */
function dune(b: Brush, x: number, top: number, half: number, deep: number, bright: string, dark: string) {
  const { ctx } = b, foot = 0.2;
  lift(b, 0.05, 0.2);
  ctx.beginPath();
  ctx.moveTo(x - half * 1.2, foot);
  ctx.bezierCurveTo(x - half * 0.7, foot * 0.6, x - half * 0.4, top * 0.7, x, top);
  ctx.bezierCurveTo(x + half * 0.32, top * 0.5, x + half * 0.7, foot * 0.7, x + half * 1.15, foot);
  ctx.lineTo(x + half * 1.15, deep);
  ctx.lineTo(x - half * 1.2, deep);
  ctx.closePath();
  ctx.fillStyle = b.c(lighter(bright, 0.12));
  ctx.fill();
  flat(b);
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.bezierCurveTo(x + half * 0.32, top * 0.5, x + half * 0.7, foot * 0.7, x + half * 1.15, foot);
  ctx.lineTo(x + half * 1.15, deep);
  ctx.lineTo(x + half * 0.1, deep);
  ctx.bezierCurveTo(x - half * 0.3, foot * 2.4, x + half * 0.34, foot * 0.9, x, top);
  ctx.closePath();
  ctx.fillStyle = b.c(dark);
  ctx.fill();
}

function ripplesOfSand(b: Brush, ground: (x: number) => number, color: string) {
  for (let index = 0; index < b.wide * 16; index++) {
    const x = between(b, -b.wide, b.wide), y = ground(x) + between(b, 0.08, 0.7), w = between(b, 0.08, 0.2);
    line(b, [[x - w, y], [x - w * 0.4, y - 0.012], [x + w * 0.2, y + 0.006], [x + w, y - 0.004]], b.c(b.random() > 0.5 ? lighter(color, 0.38) : lighter(color, 0.12)), 0.007, true);
  }
}

function tussock(b: Brush, x: number, y: number, h: number) {
  for (let blade = 0; blade < 7; blade++) line(b, [[x, y], [x + (blade - 3) * h * 0.12, y - h * 0.6], [x + (blade - 3) * h * 0.26, y - h * (0.9 - Math.abs(blade - 3) * 0.12)]], b.c(blade % 2 ? "#a9a45c" : "#c9bd76"), h * 0.07, true);
}

/** The white trunk and thin crown of a ghost gum. */
function ghostGum(b: Brush, x: number, y: number, h: number) {
  roundTree(b, x, y, h, "#8fae72");
  line(b, [[x, y], [x + h * 0.02, y - h * 0.44]], b.c("#fbf6ee"), h * 0.05);
  line(b, [[x, y - h * 0.36], [x - h * 0.12, y - h * 0.6]], b.c("#fbf6ee"), h * 0.022);
  line(b, [[x + h * 0.01, y - h * 0.42], [x + h * 0.13, y - h * 0.66]], b.c("#fbf6ee"), h * 0.022);
}
