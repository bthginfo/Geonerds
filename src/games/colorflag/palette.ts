import type { Difficulty, Locale } from "@/lib/types";
import { shuffle } from "@/lib/utils";

/** Perceptual colour space: equal distances look equally different, unlike distances in RGB. */
export interface Lab { l: number; a: number; b: number }

export function toLab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function colorDistance(left: string, right: string): number {
  const a = toLab(left), b = toLab(right);
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

/** Share of the way to the exact colour, for mixing: 1 is identical, black against white is 0. */
export const closeness = (left: string, right: string) => Math.max(0, 1 - colorDistance(left, right) / 0.5);

export type PaintFamily = "red" | "orange" | "yellow" | "green" | "turquoise" | "blue" | "purple" | "brown" | "beige" | "white" | "gray" | "black";

/** What people call a flag colour. Checked against every colour in the data. */
export function paintFamily(hex: string): PaintFamily {
  const { l, a, b } = toLab(hex), chroma = Math.hypot(a, b), hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  if (l < 0.2) return "black";
  if (chroma < 0.03) return l > 0.92 ? "white" : l > 0.4 ? "gray" : "black";
  if (hue < 100 && hue > 30 && chroma < 0.13) return l > 0.7 ? "beige" : "brown";
  if (hue < 36 || hue >= 345) return "red";
  if (hue < 78) return "orange";
  if (hue < 118) return "yellow";
  if (hue < 194) return "green";
  if (hue < 218) return "turquoise";
  if (hue < 292) return "blue";
  return "purple";
}

const NAMES: Record<PaintFamily, readonly [de: string, en: string]> = {
  red: ["Rot", "Red"], orange: ["Orange", "Orange"], yellow: ["Gelb", "Yellow"], green: ["Grün", "Green"], turquoise: ["Türkis", "Turquoise"], blue: ["Blau", "Blue"],
  purple: ["Violett", "Purple"], brown: ["Braun", "Brown"], beige: ["Beige", "Beige"], white: ["Weiß", "White"], gray: ["Grau", "Gray"], black: ["Schwarz", "Black"],
};
type Shade = "light" | "plain" | "dark";

function ownShade(hex: string, family: PaintFamily): Shade {
  const { l } = toLab(hex);
  if (family === "blue") return l >= 0.62 ? "light" : l < 0.345 ? "dark" : "plain";
  if (family === "green") return l >= 0.66 ? "light" : l < 0.42 ? "dark" : "plain";
  return family === "red" && l < 0.475 ? "dark" : "plain";
}

/** Names for the paints of one box. Two shades of the same colour never share a name. */
export function paintNames(hexes: readonly string[], locale: Locale): string[] {
  const families = hexes.map(paintFamily);
  return hexes.map((hex, index) => {
    const family = families[index], own = ownShade(hex, family), { l } = toLab(hex);
    let shade: Shade = own;
    // One bright green is simply green; it is light green next to a darker one.
    if (family === "green" && own === "light" && families.filter((entry) => entry === family).length === 1) shade = "plain";
    const twin = hexes.find((other, at) => at !== index && families[at] === family && ownShade(other, family) === own);
    if (twin !== undefined) {
      const darker = l < toLab(twin).l;
      shade = own === "plain" ? (darker ? "dark" : "plain") : own === "dark" ? (darker ? "dark" : "plain") : darker ? "plain" : "light";
    }
    const [de, en] = NAMES[family];
    if (shade === "plain") return locale === "de" ? de : en;
    return locale === "de" ? `${shade === "light" ? "Hell" : "Dunkel"}${de.toLowerCase()}` : `${shade === "light" ? "Light" : "Dark"} ${en.toLowerCase()}`;
  });
}

const INK = { red: "#d52b1e", wine: "#74122b", orange: "#f77f00", yellow: "#fcd116", green: "#009543", pine: "#00482b", lime: "#43b02a", sky: "#6ab2e7", azure: "#0072ce", blue: "#0038a8", white: "#ffffff", black: "#000000" };

/** The shade a player could mix up with this one: maroon for red, light blue for blue. */
function lookalike(hex: string): string | null {
  const { l } = toLab(hex);
  switch (paintFamily(hex)) {
    case "red": return l < 0.49 ? "#e4002b" : INK.wine;
    case "blue": return l < 0.345 ? INK.azure : l < 0.56 ? INK.sky : INK.blue;
    case "green": return l < 0.5 ? INK.lime : INK.pine;
    case "yellow": return INK.orange;
    case "orange": return INK.yellow;
    case "turquoise": return INK.blue;
    default: return null;
  }
}

/** The paints on offer for one flag: its own, colours it does not have, and harder shades of the ones it has. */
export function paintBox(own: readonly string[], difficulty: Difficulty, random: () => number): string[] {
  const size = own.length > 4 ? 8 : own.length === 2 && difficulty === "easy" ? 4 : 6;
  const box = [...own];
  // Never more than two shades of a colour, and those clearly apart.
  const fits = (hex: string) => box.every((other) => colorDistance(other, hex) > 0.165) && box.filter((other) => paintFamily(other) === paintFamily(hex)).length < 2;
  const tricky = difficulty === "easy" ? 0 : difficulty === "medium" ? 1 : 2;
  for (const hex of shuffle(own.map(lookalike).filter((entry) => entry !== null), random)) if (box.length < Math.min(size, own.length + tricky) && fits(hex)) box.push(hex);
  const families = new Set(own.map(paintFamily));
  const strangers = [INK.red, INK.blue, INK.green, INK.yellow, INK.white, INK.black, INK.orange, INK.sky].filter((hex) => {
    // On the easy level nothing close to a colour of the flag.
    if (hex === INK.orange) return difficulty !== "easy" || !families.has("yellow");
    if (hex === INK.sky || hex === INK.blue) return !families.has("blue") && !families.has("turquoise");
    return !families.has(paintFamily(hex));
  });
  for (const hex of shuffle(strangers, random)) if (box.length < size && fits(hex)) box.push(hex);
  for (const hex of [INK.sky, INK.orange, INK.lime, INK.wine, INK.pine, "#7b3f00"]) if (box.length < size && fits(hex)) box.push(hex);
  return shuffle(box, random);
}
