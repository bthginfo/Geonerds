import * as THREE from "three";

/** OKLCH to linear sRGB. Chroma is reduced until the colour fits the gamut, so hue and lightness stay. */
export function oklch(l, c, h) {
  const angle = (h * Math.PI) / 180;
  for (let chroma = c; ; chroma *= 0.94) {
    const a = chroma * Math.cos(angle), b = chroma * Math.sin(angle);
    const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
      -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
      -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
    ];
    if (chroma < 0.002 || rgb.every((value) => value >= -0.0005 && value <= 1.0005)) return rgb.map((value) => Math.min(1, Math.max(0, value)));
  }
}

/** THREE.Color from [l, c, h], a hex string or an existing colour. */
export function color(value) {
  if (value instanceof THREE.Color) return value;
  if (Array.isArray(value)) return new THREE.Color().setRGB(...oklch(...value), THREE.LinearSRGBColorSpace);
  return new THREE.Color(value);
}

const encode = (value) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

/** CSS colour for canvas drawing, from the same inputs. */
export function css(value, alpha = 1) {
  const { r, g, b } = color(value);
  const [red, green, blue] = [r, g, b].map((channel) => Math.round(255 * encode(channel)));
  return `rgba(${red},${green},${blue},${alpha})`;
}

/** The accents every cover may borrow, so that the pictures read as one set. */
export const ACCENT = {
  coral: [0.68, 0.19, 30],
  red: [0.6, 0.21, 26],
  orange: [0.75, 0.165, 58],
  sun: [0.87, 0.165, 90],
  lime: [0.84, 0.18, 122],
  leaf: [0.7, 0.16, 150],
  mint: [0.86, 0.1, 168],
  teal: [0.68, 0.115, 192],
  sky: [0.76, 0.12, 232],
  blue: [0.58, 0.2, 258],
  violet: [0.6, 0.2, 292],
  pink: [0.74, 0.16, 350],
  sand: [0.92, 0.045, 85],
  paper: [0.985, 0.004, 90],
  ink: [0.24, 0.04, 265],
};
