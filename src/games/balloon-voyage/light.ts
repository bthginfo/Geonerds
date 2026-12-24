/** Colours of the day. One phase from 0 to 1 is one day: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 night. */
export type Rgb = readonly [number, number, number];

export const mix = (a: Rgb, b: Rgb, f: number): Rgb => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
export const css = (c: Rgb, alpha = 1) => (alpha >= 1 ? `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})` : `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${alpha})`);
export const times = (a: Rgb, b: Rgb): Rgb => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
export const hex = (text: string): Rgb => { const n = parseInt(text.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (x: number) => { const f = clamp(x); return f * f * (3 - 2 * f); };

export interface Light {
  top: Rgb; mid: Rgb; low: Rgb;
  /** Air between the viewer and distant mountains. */
  haze: Rgb;
  /** Factor for everything the sun lights. */
  tint: Rgb;
  /** 0 by day, 1 at night: stars, lit windows. */
  night: number;
}

interface Key extends Light { at: number }
const key = (at: number, top: string, mid: string, low: string, haze: string, tint: Rgb, night: number): Key => ({ at, top: hex(top), mid: hex(mid), low: hex(low), haze: hex(haze), tint, night });

const DAY: Key[] = [
  key(0, "#5f78b4", "#eeb3a3", "#ffe2b6", "#f0c7b6", [1.02, 0.9, 0.86], 0.12),
  key(0.1, "#4f97d0", "#a9d6ea", "#fbedd2", "#d3e2e4", [1.02, 0.99, 0.95], 0),
  key(0.28, "#3585c6", "#8fcbe6", "#e2f3ee", "#c3dfe8", [1, 1, 1], 0),
  key(0.42, "#4789bf", "#b3d2d8", "#ffe7b8", "#e0d8c4", [1.03, 0.97, 0.87], 0),
  key(0.5, "#474a8c", "#df8b80", "#ffc888", "#e3a48f", [1.02, 0.8, 0.72], 0.05),
  key(0.57, "#2f3272", "#b1588a", "#ff9d73", "#b56f8c", [0.8, 0.6, 0.68], 0.35),
  key(0.65, "#151f52", "#3d4585", "#84659c", "#474c86", [0.44, 0.45, 0.7], 0.85),
  key(0.74, "#0a1236", "#1a2c66", "#38568f", "#273d74", [0.33, 0.4, 0.64], 1),
  key(0.88, "#0d1740", "#22336f", "#4d6497", "#304580", [0.35, 0.42, 0.65], 1),
  key(0.95, "#2f3e7e", "#8d7ba9", "#e6a895", "#8f86a8", [0.66, 0.62, 0.74], 0.55),
  key(1, "#5f78b4", "#eeb3a3", "#ffe2b6", "#f0c7b6", [1.02, 0.9, 0.86], 0.12),
];

export function lightAt(phase: number): Light {
  const p = ((phase % 1) + 1) % 1;
  let i = 0;
  while (i < DAY.length - 2 && DAY[i + 1].at <= p) i++;
  const a = DAY[i], b = DAY[i + 1], f = smooth((p - a.at) / (b.at - a.at));
  return { top: mix(a.top, b.top, f), mid: mix(a.mid, b.mid, f), low: mix(a.low, b.low, f), haze: mix(a.haze, b.haze, f), tint: mix(a.tint, b.tint, f), night: a.night + (b.night - a.night) * f };
}

/** Length of a day in route seconds. */
export const DAY_SECONDS = 74;

/** Colours of the land: the ridge, then three paper sheets in front of it, each darker. */
export const LAND: Record<string, readonly [Rgb, Rgb, Rgb, Rgb]> = {
  f: [hex("#8fb666"), hex("#6d9b5a"), hex("#4f7f52"), hex("#36624a")],
  t: [hex("#4f9a62"), hex("#377f57"), hex("#28664c"), hex("#1b4c3e")],
  b: [hex("#7aa07a"), hex("#578368"), hex("#3f6957"), hex("#2b4f47")],
  m: [hex("#d0c078"), hex("#afae62"), hex("#7e9455"), hex("#4f7850")],
  a: [hex("#e6c169"), hex("#cfa450"), hex("#ab8745"), hex("#7f6a3c")],
  p: [hex("#d2c883"), hex("#afb068"), hex("#84955b"), hex("#5a7652")],
  d: [hex("#f6d796"), hex("#e8bc78"), hex("#cf975e"), hex("#a9714e")],
  r: [hex("#d9ac82"), hex("#bf8c68"), hex("#99705c"), hex("#73554f")],
  u: [hex("#b0b58d"), hex("#8f9a79"), hex("#6d7c69"), hex("#505f58")],
  i: [hex("#f4f8fb"), hex("#dbe7f0"), hex("#b7cddd"), hex("#8aa9c2")],
  l: [hex("#a8b886"), hex("#83986c"), hex("#617a58"), hex("#455f4a")],
  s: [hex("#d9c48f"), hex("#b9a67c"), hex("#8c8a72"), hex("#5f6a66")],
};
export const ROCK: Rgb = hex("#a39a94"), SNOW: Rgb = hex("#fbfdff"), WATER: readonly [Rgb, Rgb, Rgb] = [hex("#5fb4cf"), hex("#2f87b4"), hex("#175c8f")];

/** Height in metres above which snow lies all year, by latitude; a little lower than nature's, for the picture. */
export function snowLine(lat: number) {
  const table: [number, number][] = [[0, 4650], [18, 4900], [30, 4500], [38, 3100], [45, 2250], [52, 1650], [60, 1150], [66, 750], [72, 350], [90, 0]], a = Math.abs(lat);
  let i = 0;
  while (i < table.length - 2 && table[i + 1][0] <= a) i++;
  const [x0, y0] = table[i], [x1, y1] = table[i + 1];
  return y0 + ((y1 - y0) * (a - x0)) / (x1 - x0);
}
