import { withViewBox } from "./template";
import { colorDistance } from "./palette";

/** One thing to paint: every place in the flag that shares this colour. */
export interface PaintArea {
  hex: string;
  /** Shades of the same paint, for instance inside a coat of arms. */
  also?: string[];
  /** Where a small area is: centre in percent of width and height, radius in percent of the width. */
  spot?: number[];
}

const NAMED: Record<string, string> = { red: "#ff0000", green: "#008000", gold: "#ffd700", olive: "#808000", purple: "#800080", black: "#000000", white: "#ffffff", blue: "#0000ff", yellow: "#ffff00" };

function inkOf(token: string): string | null {
  const value = token.trim().toLowerCase();
  if (NAMED[value]) return NAMED[value];
  if (/^#[\da-f]{3}$/.test(value)) return `#${[...value.slice(1)].map((part) => part + part).join("")}`;
  return /^#[\da-f]{6}$/.test(value) ? value : null;
}

/** Which area an ink of the drawing belongs to, -1 for the fine details nobody is asked about. */
export function areaOf(hex: string, areas: readonly PaintArea[]): number {
  const exact = areas.findIndex((area) => area.hex === hex || area.also?.includes(hex));
  return exact >= 0 ? exact : areas.findIndex((area) => colorDistance(area.hex, hex) < 0.032);
}

/**
 * A flag drawing as a stencil: opaque where `open` is true for the ink, clear everywhere else.
 * As a CSS mask it turns paint, hatching and freely mixed colours into plain backgrounds.
 */
export function stencil(source: string, open: (hex: string) => boolean): string {
  const paint = (token: string) => { const hex = inkOf(token); return hex === null ? token : open(hex) ? "#fff" : "#000"; };
  const drawing = withViewBox(source);
  const root = /<svg\b[^>]*>/i.exec(drawing)?.[0];
  const box = /viewBox\s*=\s*["']([^"']+)["']/i.exec(root ?? "")?.[1].trim().split(/[\s,]+/).map(Number);
  if (!root || box?.length !== 4) throw new Error("Not a flag drawing");
  const [x, y, width, height] = box, frame = `x="${x}" y="${y}" width="${width}" height="${height}"`;
  // Whatever the root passes on to its shapes has to survive, above all SVG's silent default of black.
  let inherited = root.slice(4, -1).replace(/\/$/, "").replace(/\s(?:xmlns(?::\w+)?|width|height|viewBox|preserveAspectRatio|id|version|class)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
  if (!/\bfill\s*=/i.test(inherited)) inherited += ' fill="#000000"';
  const recolour = (part: string) => part
    .replace(/\b(fill|stroke|stop-color)\s*=\s*(["'])([^"']+)\2/gi, (_, key: string, quote: string, value: string) => `${key}=${quote}${paint(value)}${quote}`)
    .replace(/\b(fill|stroke|stop-color)\s*:\s*([^;"'<>}]+)/gi, (_, key: string, value: string) => `${key}:${paint(value)}`);
  const shapes = drawing.slice(drawing.indexOf(root) + root.length, drawing.lastIndexOf("</svg>"));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${box.join(" ")}" width="${width}" height="${height}" preserveAspectRatio="none"><mask id="geonerds-stencil" maskUnits="userSpaceOnUse" ${frame}><g${recolour(inherited)}>${recolour(shapes)}</g></mask><rect ${frame} mask="url(#geonerds-stencil)"/></svg>`;
}

export interface Artwork {
  /** One stencil per area, as object URLs. */
  areas: string[];
  /** Everything nobody has to paint. */
  rest: string;
  /** The whole outline; only Nepal's flag does not fill its frame. */
  all: string;
  /** Keeps the decoded pictures alive, so that no stencil flashes in late. */
  images: HTMLImageElement[];
}

export async function loadArtwork(code: string, areas: readonly PaintArea[]): Promise<Artwork> {
  const response = await fetch(`/flags-true/${code}.svg`);
  if (!response.ok) throw new Error(`Flag ${code}: ${response.status}`);
  const source = await response.text();
  const cut = (open: (hex: string) => boolean) => URL.createObjectURL(new Blob([stencil(source, open)], { type: "image/svg+xml" }));
  const artwork = { areas: areas.map((_, index) => cut((hex) => areaOf(hex, areas) === index)), rest: cut((hex) => areaOf(hex, areas) < 0), all: cut(() => true) };
  const images = await Promise.all([...artwork.areas, artwork.rest, artwork.all].map((url) => new Promise<HTMLImageElement>((resolve) => {
    const image = new Image();
    image.onload = image.onerror = () => resolve(image);
    image.src = url;
  })));
  return { ...artwork, images };
}

export function dropArtwork(artwork: Artwork) {
  for (const url of [...artwork.areas, artwork.rest, artwork.all]) URL.revokeObjectURL(url);
}
