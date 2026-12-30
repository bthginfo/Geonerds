/** The colours of the hour: everything in the picture follows the height of the sun. */

export type Rgb = readonly [number, number, number];

export const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
export const css = ([r, g, b]: Rgb, alpha = 1) => (alpha >= 1 ? `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})` : `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${alpha.toFixed(3)})`);
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export interface Light {
  /** Sky from the top over the middle to the horizon. */
  high: Rgb; middle: Rgb; low: Rgb;
  /** The sun's disc and the shine around it. */
  sun: Rgb; shine: Rgb;
  /** 0 by day, 1 at night: how far the land lies in the dark and the windows are lit. */
  dark: number;
  /** Golden light on the land around sunrise and sunset. */
  gold: number;
}

/** Even the darkest hour is a Nordic summer night: blue, never black. */
const HOURS: readonly { at: number; high: Rgb; middle: Rgb; low: Rgb; sun: Rgb; shine: Rgb; dark: number; gold: number }[] = [
  { at: -20, high: rgb("#1d2660"), middle: rgb("#31408a"), low: rgb("#5868b0"), sun: rgb("#ff8a4a"), shine: rgb("#7f86d6"), dark: 1, gold: 0 },
  { at: -10, high: rgb("#2a3678"), middle: rgb("#5360ad"), low: rgb("#a08fcb"), sun: rgb("#ff8a4a"), shine: rgb("#c79ad0"), dark: 0.94, gold: 0 },
  { at: -5, high: rgb("#3f5099"), middle: rgb("#8a86c8"), low: rgb("#f0a9b4"), sun: rgb("#ff8548"), shine: rgb("#ffab98"), dark: 0.66, gold: 0.25 },
  { at: -1, high: rgb("#5c79bf"), middle: rgb("#c2a5cf"), low: rgb("#ffb98a"), sun: rgb("#ff8a3c"), shine: rgb("#ffb57a"), dark: 0.32, gold: 0.8 },
  { at: 4, high: rgb("#6c9bd6"), middle: rgb("#d6cadb"), low: rgb("#ffd596"), sun: rgb("#ffa53a"), shine: rgb("#ffd28a"), dark: 0.12, gold: 0.9 },
  { at: 12, high: rgb("#6db1e6"), middle: rgb("#bfe0ef"), low: rgb("#fff0c6"), sun: rgb("#ffc43a"), shine: rgb("#ffeaa6"), dark: 0.03, gold: 0.4 },
  { at: 30, high: rgb("#66b8f0"), middle: rgb("#a8dcf8"), low: rgb("#eaf8f2"), sun: rgb("#ffd23f"), shine: rgb("#fff3b8"), dark: 0, gold: 0.05 },
  { at: 90, high: rgb("#52abec"), middle: rgb("#93d2f6"), low: rgb("#def4f8"), sun: rgb("#ffdc4d"), shine: rgb("#fff6c4"), dark: 0, gold: 0 },
];

/** The light at a height of the sun in degrees. */
export function lightAt(height: number): Light {
  const next = HOURS.findIndex((hour) => hour.at >= height);
  if (next <= 0) return HOURS[next === 0 ? 0 : HOURS.length - 1];
  const a = HOURS[next - 1], b = HOURS[next], t = (height - a.at) / (b.at - a.at);
  return mixLight(a, b, t);
}

export function mixLight(a: Light, b: Light, t: number): Light {
  return {
    high: mixRgb(a.high, b.high, t), middle: mixRgb(a.middle, b.middle, t), low: mixRgb(a.low, b.low, t), sun: mixRgb(a.sun, b.sun, t), shine: mixRgb(a.shine, b.shine, t),
    dark: a.dark + (b.dark - a.dark) * t, gold: a.gold + (b.gold - a.gold) * t,
  };
}

/**
 * While the player guesses there is no hour yet. The more light they pull open,
 * the brighter the picture: from the blue of a polar night to high noon.
 */
export const guessHeight = (minutes: number) => {
  const hours = minutes / 60;
  return hours < 2 ? -14 + hours * 4 : hours < 6 ? -6 + (hours - 2) * 3.5 : hours < 12 ? 8 + (hours - 6) * 4 : 32 + (hours - 12) * 1.5;
};

/** The land is painted three times: in full light, at sunset and at night. */
export type Hour = "day" | "evening" | "night";

/** What the light of the hour makes of a colour. In the evening paper turns rose and shadows violet, and greens stay green; at night everything sinks into blue but keeps a trace of itself. */
export function inLight([r, g, b]: Rgb, hour: Hour): Rgb {
  if (hour === "day") return [r, g, b];
  if (hour === "night") return [r * 0.27 + 20, g * 0.33 + 30, b * 0.42 + 74];
  const gray = r * 0.3 + g * 0.59 + b * 0.11, rich = (value: number) => gray + (value - gray) * 1.3;
  return [Math.max(0, rich(r) * 0.78 + 22), Math.max(0, rich(g) * 0.6 + 20), Math.max(0, rich(b) * 0.62 + 52)];
}

/** Which two paintings mix when the land lies so far in the dark, and how much of the second lies on top. */
export const hoursAt = (dark: number): { under: Hour; over: Hour; share: number } =>
  dark < 0.5 ? { under: "day", over: "evening", share: dark * 2 } : { under: "evening", over: "night", share: dark * 2 - 1 };

export const smooth = (t: number) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
