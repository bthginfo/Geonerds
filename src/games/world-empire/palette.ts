import type { RivalId } from "./engine";

/* Colours of the war table (dark) and the parchment (light). Rivals also differ by pattern and crest. */

export interface Tone {
  fill: string;
  side: string;
  edge: string;
  inner: string;
  glow: string;
  pattern: CanvasPattern | null;
}
export interface Palette {
  sea: [string, string];
  graticule: string;
  shore: string;
  land: string;
  landSide: string;
  outside: string;
  target: string;
  border: string;
  dot: string;
  select: string;
  crest: string;
  label: string;
  labelText: string;
  /** Index 0 is the player, then the rivals in campaign order. */
  empires: Tone[];
}

type Motif = "stripes" | "dots" | "cross" | "bars" | "chevron";
export const PLAYER_COLOR = { dark: "#2f9bff", light: "#1f6fe0" };
export const RIVAL_LOOK: Record<RivalId, { dark: string; light: string; motif: Motif }> = {
  compass: { dark: "#f0a83c", light: "#e08a12", motif: "stripes" },
  ember: { dark: "#e8527f", light: "#cf2f63", motif: "dots" },
  dusk: { dark: "#a98af0", light: "#7d57d6", motif: "cross" },
  moss: { dark: "#8cbf4d", light: "#5f9422", motif: "bars" },
  quill: { dark: "#d3d8e2", light: "#6f7786", motif: "chevron" },
};

/** Mixes a hex colour with black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number, alpha = 1): string {
  const target = amount < 0 ? 0 : 255;
  const part = (at: number) => { const v = parseInt(hex.slice(at, at + 2), 16); return Math.round(v + (target - v) * Math.abs(amount)); };
  return `rgba(${part(1)}, ${part(3)}, ${part(5)}, ${alpha})`;
}

function motifPattern(ctx: CanvasRenderingContext2D, motif: Motif, color: string): CanvasPattern | null {
  const size = 10;
  const scale = 2;
  const tile = document.createElement("canvas");
  tile.width = tile.height = size * scale;
  const t = tile.getContext("2d");
  if (!t) return null;
  t.scale(scale, scale);
  t.strokeStyle = t.fillStyle = color;
  t.lineWidth = 2;
  t.beginPath();
  if (motif === "stripes" || motif === "cross") for (const d of [-size, 0, size]) { t.moveTo(d - 1, size + 1); t.lineTo(d + size + 1, -1); }
  if (motif === "cross") for (const d of [-size, 0, size]) { t.moveTo(d - 1, -1); t.lineTo(d + size + 1, size + 1); }
  if (motif === "bars") { t.moveTo(0, 2.5); t.lineTo(size, 2.5); t.moveTo(0, 7.5); t.lineTo(size, 7.5); }
  if (motif === "chevron") { t.moveTo(0, 7); t.lineTo(size / 2, 3); t.lineTo(size, 7); }
  if (motif === "cross") t.lineWidth = 1.2;
  t.stroke();
  if (motif === "dots") for (const [x, y] of [[2.5, 2.5], [7.5, 7.5]]) { t.beginPath(); t.arc(x, y, 1.6, 0, Math.PI * 2); t.fill(); }
  // Drawn at double size; the board scales it back.
  const half = document.createElement("canvas");
  half.width = half.height = size;
  half.getContext("2d")?.drawImage(tile, 0, 0, size, size);
  return ctx.createPattern(half, "repeat");
}

export function buildPalette(ctx: CanvasRenderingContext2D, dark: boolean, rivals: RivalId[]): Palette {
  const tone = (hex: string, motif: Motif | null): Tone => ({
    fill: motif ? shade(hex, dark ? -0.16 : 0.12) : hex,
    side: shade(hex, dark ? -0.62 : -0.45),
    edge: shade(hex, dark ? 0.45 : motif ? -0.35 : 0.72),
    inner: motif ? shade(hex, dark ? -0.5 : -0.35, 0.8) : shade(hex, 0.7, 0.6),
    glow: shade(hex, dark ? 0.1 : 0, motif ? 0.3 : 0.2),
    pattern: motif ? motifPattern(ctx, motif, shade(hex, dark ? -0.55 : -0.3, 0.55)) : null,
  });
  const empires = [tone(PLAYER_COLOR[dark ? "dark" : "light"], null), ...rivals.map((id) => tone(RIVAL_LOOK[id][dark ? "dark" : "light"], RIVAL_LOOK[id].motif))];
  return dark
    ? {
      sea: ["#13283f", "#070d18"], graticule: "rgba(140, 180, 220, 0.09)", shore: "rgba(110, 170, 220, 0.13)", land: "#46536a", landSide: "#293449", outside: "#364258",
      target: "#6b7c98", border: "rgba(12, 18, 30, 0.85)", dot: "#c5d2e6", select: "#fff3c4", crest: "#ffffff", label: "rgba(8, 13, 24, 0.9)", labelText: "#ffffff", empires,
    }
    : {
      sea: ["#dfe9e6", "#b9cdd0"], graticule: "rgba(70, 90, 100, 0.13)", shore: "rgba(255, 255, 255, 0.42)", land: "#efe2c4", landSide: "#a58d63", outside: "#d8d2bf",
      target: "#fff6dc", border: "rgba(112, 86, 48, 0.75)", dot: "#5f4a28", select: "#3b2503", crest: "#ffffff", label: "rgba(255, 253, 246, 0.95)", labelText: "#2a1d08", empires,
    };
}
