import { createSeededRandom } from "@/lib/random";
import type { Size } from "./camera";
import { FADE, type Layout } from "./layout";

/** The night around the map: the sea below it, and the sky behind the ghost and its words, into which the map fades. */

export function seaOf(ctx: CanvasRenderingContext2D, { height }: Size): CanvasGradient {
  const sea = ctx.createLinearGradient(0, 0, 0, height);
  sea.addColorStop(0, "#0d0e33"); sea.addColorStop(0.55, "#14174a"); sea.addColorStop(1, "#1d1c55");
  return sea;
}

function moon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const halo = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 2.6);
  halo.addColorStop(0, "rgba(243,223,166,.34)"); halo.addColorStop(0.4, "rgba(190,150,220,.12)"); halo.addColorStop(1, "rgba(150,120,220,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  const face = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  face.addColorStop(0, "#fffbe8"); face.addColorStop(0.62, "#f3dfa6"); face.addColorStop(1, "#e0c890");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(196,164,104,.38)";
  for (const [dx, dy, size] of [[-0.42, -0.3, 0.2], [0.3, 0.32, 0.24], [0.42, -0.36, 0.13], [-0.2, 0.46, 0.12]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, size * r, 0, Math.PI * 2); ctx.fill(); }
}

export interface Panel { picture: HTMLCanvasElement; x: number; y: number; width: number; height: number }

/** The sky as a picture of its own: it lies over the map, and the map over the sea. */
export function skyPanel(layout: Layout, { width, height }: Size, ratio: number): Panel {
  const beside = layout.place === "beside", x = beside ? layout.map.w - FADE : 0;
  const panel: Panel = { picture: document.createElement("canvas"), x, y: 0, width: beside ? width - x : width, height: beside ? height : layout.map.y + FADE };
  panel.picture.width = Math.round(panel.width * ratio); panel.picture.height = Math.round(panel.height * ratio);
  const ctx = panel.picture.getContext("2d")!, w = panel.width, h = panel.height;
  ctx.scale(ratio, ratio);
  const night = ctx.createLinearGradient(0, 0, 0, h);
  night.addColorStop(0, "#140b30"); night.addColorStop(0.6, "#20124a"); night.addColorStop(1, beside ? "#3a1c60" : "#24175a");
  ctx.fillStyle = night; ctx.fillRect(0, 0, w, h);
  const random = createSeededRandom("sky"), stars = Math.round((w * h) / 2600);
  for (let i = 0; i < stars; i++) {
    ctx.fillStyle = `rgba(${random() < 0.3 ? "255,232,190" : "214,208,255"},${(0.2 + random() * 0.55).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(random() * w, random() * h, 0.5 + random() * 0.75, 0, Math.PI * 2); ctx.fill();
  }
  const { nest, words, hint } = layout;
  if (!nest && beside) { const top = words.y + words.h, free = hint.y - top; moon(ctx, words.x + words.w / 2 - x, top + free / 2, Math.min(58, free * 0.38)); }
  if (nest) {
    // It peeps out behind the shoulder of the ghost.
    const r = Math.min(layout.place === "beside" ? 74 : 40, Math.min(nest.w, nest.h) * 0.27), cx = nest.x + nest.w / 2, cy = nest.y + nest.h / 2, half = Math.min(nest.w, nest.h, 300) / 2;
    moon(ctx, beside ? cx + half * 0.72 - x : Math.max(r + 8, cx - half * 0.62), Math.max(nest.y + r + 2, cy - half * 0.62), r);
  }
  // Fades out where the map begins.
  ctx.globalCompositeOperation = "destination-out";
  const edge = beside ? ctx.createLinearGradient(0, 0, FADE, 0) : ctx.createLinearGradient(0, h, 0, h - FADE);
  for (const [at, alpha] of [[0, 1], [0.35, 0.72], [0.7, 0.22], [1, 0]]) edge.addColorStop(at, `rgba(0,0,0,${alpha})`);
  ctx.fillStyle = edge;
  if (beside) ctx.fillRect(0, 0, FADE, h); else ctx.fillRect(0, h - FADE, w, FADE);
  return panel;
}
