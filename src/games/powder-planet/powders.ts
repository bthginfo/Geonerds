/**
 * Seven powders on a ring, ordered by hue. Whatever two clouds mix to is a place on
 * the ring between them, so a mixture is always a clear colour, never brown or grey.
 */

/** Lightness, chroma and hue (OKLCH) of each powder, in the order of the ring. */
const TONES = [
  [0.66, 0.245, 358], // magenta
  [0.77, 0.172, 62], // saffron
  [0.9, 0.178, 97], // sun yellow
  [0.82, 0.21, 130], // leaf green
  [0.8, 0.135, 187], // turquoise
  [0.71, 0.152, 236], // sky blue
  [0.59, 0.245, 296], // violet
] as const;

export const POWDERS = TONES.length;
export type Rgb = [number, number, number];

const RAD = Math.PI / 180;

/** Linear light red, green and blue; may lie outside 0 to 1. */
function linear(l: number, c: number, h: number): Rgb {
  const a = c * Math.cos(h * RAD), b = c * Math.sin(h * RAD);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
}

/** The strongest version of a colour a screen can show, as linear light. */
export function toLinear(l: number, c: number, h: number): Rgb {
  let chroma = c, rgb = linear(l, chroma, h);
  while (chroma > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) { chroma -= 0.004; rgb = linear(l, chroma, h); }
  return rgb.map((v) => Math.min(1, Math.max(0, v))) as Rgb;
}

/** Lightness and chroma of a linear colour, to check mixtures. */
export function shadeOf([r, g, b]: Rgb): { l: number; c: number } {
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { l: 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z, c: Math.hypot(1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z, 0.0259040371 * x + 0.7827717662 * y - 0.8086757660 * z) };
}

/** Where a powder sits on the ring, 0 to 1. */
export const placeOf = (powder: number) => powder / POWDERS;

/** The colour at a place on the ring, between powders where it falls between them. */
export function colourAt(place: number): Rgb {
  const x = (((place % 1) + 1) % 1) * POWDERS, i = Math.floor(x) % POWDERS, t = x - Math.floor(x), a = TONES[i], b = TONES[(i + 1) % POWDERS];
  return toLinear(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (((b[2] - a[2] + 540) % 360) - 180) * t);
}

/** From one place on the ring towards another by the shorter way. */
export function mixPlaces(from: number, to: number, share: number): number {
  const way = ((((to - from) % 1) + 1.5) % 1) - 0.5;
  return (((from + way * share) % 1) + 1) % 1;
}

/** The whole ring as sRGB bytes with alpha, for a texture. */
export function ringPixels(width = 256): Uint8Array {
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const rgb = colourAt((i + 0.5) / width);
    rgb.forEach((v, k) => { data[i * 4 + k] = Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255); });
    data[i * 4 + 3] = 255;
  }
  return data;
}

/** CSS colours of a powder: lit side, body and shaded side of a heap. */
export function heapColours(powder: number): { light: string; main: string; dark: string } {
  const [l, c, h] = TONES[powder];
  return { light: `oklch(${Math.min(0.95, l + 0.1).toFixed(3)} ${(c * 0.72).toFixed(3)} ${h})`, main: `oklch(${l} ${c} ${h})`, dark: `oklch(${(l - 0.13).toFixed(3)} ${(c * 0.95).toFixed(3)} ${h})` };
}

/**
 * The powder for the next bowl: never one that is already open, and rather not one
 * that was thrown nearby, so that neighbours differ. `order` breaks ties.
 */
export function nextPowder(open: readonly number[], nearby: readonly { powder: number; closeness: number }[], order: readonly number[]): number {
  let best = -1, least = Infinity;
  for (const powder of order) {
    if (open.includes(powder)) continue;
    const crowd = nearby.reduce((sum, other) => {
      const apart = Math.abs(other.powder - powder), steps = Math.min(apart, POWDERS - apart);
      return sum + other.closeness * (steps === 0 ? 1 : steps === 1 ? 0.45 : 0);
    }, 0);
    if (crowd < least - 1e-6) { least = crowd; best = powder; }
  }
  return best;
}
