import { between, line, type Brush } from "../paper";

export type Landscape = "fjord" | "lake" | "city" | "coast" | "river" | "desert" | "savannah" | "rainforest" | "mountains" | "ice";
/** Details that belong to some places only. */
export type Extra = "maypole" | "bonfire" | "snow" | "station" | "red" | "palms" | "giraffes" | "penguins" | "towers" | "suspension" | "needle" | "pyramids" | "dry" | "yurts" | "pines";

/** One sheet of paper between the horizon and the front edge of the picture. */
export interface Sheet {
  /** 0 on the horizon, 1 at the lower edge. The more light, the closer the sheets lie together. */
  depth: number;
  /** How far things reach above the ground line, in radii of the wreath. */
  top: number;
  /** How far the sheet is painted below that line. */
  body: number;
  /** Colour that goes on below the painted part; null where one looks through to the sheet behind. */
  foot: string | null;
  /** Water has no colour of its own: it mirrors the sky, tinted with this, and the sun glitters on it. */
  water?: string;
  paint: (b: Brush) => void;
}

export type Plan = (has: (extra: Extra) => boolean) => Sheet[];

/** A gentle line of hills as a function of x: a few waves that never repeat visibly. */
export const waves = (height: number, seed: number) => (x: number) =>
  height * (0.55 * Math.sin(x * 1.9 + seed) + 0.3 * Math.sin(x * 4.3 + seed * 2.7) + 0.15 * Math.sin(x * 9.1 + seed * 5.1));

/** Points of a line across the whole picture. */
export const across = (b: Brush, y: (x: number) => number, step = 0.12): [number, number][] => {
  const points: [number, number][] = [];
  for (let x = -b.wide - 0.1; x <= b.wide + 0.1 + step; x += step) points.push([x, y(x)]);
  return points;
};

/** 0 in the middle of the picture, 1 outside of the wreath: the view under the sun stays free. */
export const aside = (x: number, from = 0.45, to = 1.15) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Fine lines on the water, longer and wider apart towards the front. */
export function ripples(b: Brush) {
  for (let index = 0; index < b.wide * 26; index++) {
    const y = 0.03 + between(b, 0, 1) ** 1.6 * 1.4, x = between(b, -b.wide, b.wide), w = (0.05 + y * 0.16) * between(b, 0.6, 1.5);
    line(b, [[x - w / 2, y], [x + w / 2, y]], b.night ? "rgba(190,205,255,0.16)" : "rgba(255,255,255,0.3)", 0.006 + y * 0.006);
  }
}
