import { between, blob, darker, flat, lift, lighter, line, pick, shape, sheet, type Brush } from "../paper";
import { bush, meadow, palm, poplar, umbrellaPine } from "../plants";
import { flatHouse, rowBoat, sailBoat } from "../props";
import { across, aside, ripples, waves, type Plan } from "./kit";

/** A bay by a warm sea: white houses on the hill, sails, a beach under pines or palms. */
export const coast: Plan = (has) => [
  {
    depth: 0, top: 0.85, body: 0.05, foot: null,
    paint(b) {
      const far = (x: number) => -aside(x, 0.35, 1.5) * 0.34 + waves(0.03, 2.2)(x) * aside(x, 0.2, 0.8);
      sheet(b, across(b, far), ["#a9c3dc", "#bfd3e4"], { edge: 0.25, to: 0.03 });
      // The town climbs up the headland on the left
      const hill = (x: number) => 0.03 - Math.max(0, Math.min(1, (-x - 0.5) / 0.9)) ** 0.8 * 0.4 + waves(0.015, 5)(x), points: [number, number][] = [];
      for (let x = -b.wide - 0.2; x <= -0.46; x += 0.08) points.push([x, hill(x)]);
      sheet(b, points, ["#a9b98a", "#93a978"], { shadow: 0.04, to: 0.03 });
      for (let row = 0; row < 5; row++) for (let x = -0.7 - row * 0.12; x > -b.wide; x -= between(b, 0.09, 0.15)) {
        const y = hill(x) + 0.06 + row * 0.07;
        if (y > 0.02 || b.random() < 0.16) continue;
        lift(b, 0.015, 0.2);
        flatHouse(b, x, y, between(b, 0.07, 0.11), between(b, 0.05, 0.085), pick(b, ["#fdfaf2", "#fbf3e2", "#ffffff", "#f7e3cb"]));
        if (b.random() > 0.72) poplar(b, x + 0.06, y + 0.01, 0.12, "#4f8a58");
      }
      flat(b);
    },
  },
  {
    depth: 0.01, top: 0.4, body: 1.6, foot: null, water: "#2fa3c4",
    paint(b) {
      ripples(b);
      ([[0.62, 0.05, 0.2, "#ffffff"], [0.9, 0.12, 0.29, "#ffe9b8"], [-0.36, 0.035, 0.12, "#ffffff"], [2, 0.09, 0.3, "#ffffff"], [-1.9, 0.14, 0.32, "#ffe9b8"]] as const).forEach(([x, y, h, sail]) => { lift(b, 0.02, 0.2); sailBoat(b, x, y, h, sail); });
      flat(b);
    },
  },
  {
    depth: 0.38, top: 1.1, body: 0.9, foot: "#d9b780",
    paint(b) {
      const ground = (x: number) => 0.09 - aside(x, 0.1, 1.4) * 0.17 + waves(0.012, 7)(x), tree = (x: number, h: number) => { lift(b, 0.04); if (has("palms")) palm(b, x, ground(x) + 0.03, h, x > 0 ? -0.16 : 0.14); else umbrellaPine(b, x, ground(x) + 0.03, h); };
      // Wet sand and a line of foam
      sheet(b, across(b, (x) => ground(x) - 0.035), ["#ffffff", "#ffffff"], { shadow: 0.02, edge: 0 });
      sheet(b, across(b, (x) => ground(x) - 0.016), ["#d6b88c", "#d6b88c"], { shadow: 0, edge: 0 });
      tree(1.12, 0.62); tree(-1.14, 0.72); tree(1.32, 0.5);
      for (let x = 1.75; x < b.wide; x += between(b, 0.4, 0.75)) tree(x, between(b, 0.6, 0.86));
      for (let x = -1.7; x > -b.wide; x -= between(b, 0.4, 0.75)) tree(x, between(b, 0.6, 0.86));
      flat(b);
      sheet(b, across(b, ground), ["#f6dcaa", "#d9b780"], { shadow: 0.02 });
      parasol(b, 0.72, ground(0.72) + 0.1, 0.2, "#e0563f");
      parasol(b, 0.42, ground(0.42) + 0.17, 0.2, "#2f7fc0");
      lift(b, 0.025);
      rowBoat(b, -0.62, ground(-0.62) + 0.1, 0.28, "#2f8f9f");
      flat(b);
      for (let index = 0; index < b.wide * 12; index++) { const x = between(b, -b.wide, b.wide); blob(b, x, ground(x) + between(b, 0.08, 0.6), 0.012, 0.008, b.c(pick(b, ["#e3c08a", "#fff1d0", "#c9a26c"]))); }
    },
  },
  {
    depth: 0.7, top: 0.5, body: 0.8, foot: "#4e8a50",
    paint(b) {
      const ground = (x: number) => 0.05 - aside(x, 0.3, 1.4) * 0.16 + waves(0.02, 3)(x);
      for (let x = -b.wide; x < b.wide; x += between(b, 0.16, 0.34)) if (Math.abs(x) > 0.5) { lift(b, 0.03, 0.22); if (b.random() > 0.6) agave(b, x, ground(x) + 0.03, between(b, 0.13, 0.2)); else flowering(b, x, ground(x) + 0.03, between(b, 0.08, 0.13)); }
      flat(b);
      sheet(b, across(b, ground), ["#86b765", "#4e8a50"], { shadow: 0.04 });
      meadow(b, -b.wide, b.wide, (x) => ground(x) + 0.05, { blades: Math.round(b.wide * 44), flowers: Math.round(b.wide * 9), size: 0.09, green: "#5c9a55" });
    },
  },
];

function parasol(b: Brush, x: number, y: number, h: number, color: string) {
  line(b, [[x, y], [x + h * 0.06, y - h]], b.c("#f7f2e6"), h * 0.05);
  lift(b, 0.02, 0.22);
  const top = [x + h * 0.06, y - h * 1.02] as const;
  shape(b, [[x - h * 0.42, y - h * 0.62], top, [x + h * 0.54, y - h * 0.62]], b.c(color));
  flat(b);
  shape(b, [[x - h * 0.14, y - h * 0.62], top, [x + h * 0.2, y - h * 0.62]], b.c("#fff8ea"));
}

function agave(b: Brush, x: number, y: number, r: number) {
  for (const angle of [-2.9, -0.25, -2.55, -0.6, -2.2, -0.95, -1.9, -1.25, -1.57]) {
    const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r, nx = -Math.sin(angle) * r * 0.1, ny = Math.cos(angle) * r * 0.1;
    shape(b, [[x + nx, y + ny], [px, py], [x - nx, y - ny]], b.c(Math.cos(angle) < 0 ? "#8fc0a4" : "#6fa58c"));
  }
}

function flowering(b: Brush, x: number, y: number, r: number) {
  bush(b, x, y, r, "#4f8f50");
  flat(b);
  for (let index = 0; index < 16; index++) blob(b, x + between(b, -1.05, 1.05) * r, y - between(b, 0.1, 1.05) * r, r * 0.13, r * 0.12, b.c(pick(b, ["#e0418f", "#f06fb0", lighter("#e0418f", 0.4), darker("#e0418f", 0.1)])));
}
