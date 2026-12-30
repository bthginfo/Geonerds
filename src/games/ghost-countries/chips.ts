import type { Rect } from "./camera";
import type { Line } from "./placing";

/** Draws the names of countries as small signs on the map. */

export type ChipKind = "right" | "wrong" | "home" | "name";
export interface Chip { code: string; text: string; kind: ChipKind }

export const CHIP_HEIGHT = 26;
const PAD = 8, ICON = 17;
const BACK = "rgba(15,10,42,.93)", INK = "#160e38";
const TONES: Record<ChipKind, { icon: string | null; edge: string; text: string }> = {
  right: { icon: "#63d8a0", edge: "rgba(255,224,150,.65)", text: "#fff7e0" },
  wrong: { icon: "#ff9a90", edge: "rgba(255,154,144,.5)", text: "#ffe9e6" },
  home: { icon: "#d9dbff", edge: "rgba(217,219,255,.6)", text: "#ffffff" },
  name: { icon: null, edge: "rgba(170,175,240,.4)", text: "#e6e8ff" },
};

export const widthOfChip = (ctx: CanvasRenderingContext2D, { text, kind }: Chip) => Math.ceil(ctx.measureText(text).width) + PAD * 2 + (TONES[kind].icon ? ICON + 5 : 0);

/** The line from a country to its name. The dark edge keeps it visible on golden ground. */
export function drawLead(ctx: CanvasRenderingContext2D, kind: ChipKind, [from, to]: Line, dot: boolean) {
  const { text } = TONES[kind];
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to);
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = text; ctx.lineWidth = 1.6; ctx.stroke();
  if (!dot) return;
  ctx.beginPath(); ctx.arc(...from, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = text; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
}

export function drawChip(ctx: CanvasRenderingContext2D, chip: Chip, { x, y, w, h }: Rect) {
  const { icon, edge, text } = TONES[chip.kind], left = Math.round(x), top = Math.round(y);
  ctx.beginPath(); ctx.roundRect(left + 0.5, top + 0.5, w, h, h / 2);
  ctx.fillStyle = BACK; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke();
  let start = left + PAD;
  if (icon) {
    const cx = start + ICON / 2 - 2, cy = top + h / 2 + 0.5, r = ICON / 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = icon; ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = INK; ctx.lineWidth = 2; ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    if (chip.kind === "right") { ctx.moveTo(cx - 3.6, cy + 0.2); ctx.lineTo(cx - 1, cy + 2.8); ctx.lineTo(cx + 3.8, cy - 2.8); ctx.stroke(); }
    else if (chip.kind === "wrong") { ctx.moveTo(cx - 2.8, cy - 2.8); ctx.lineTo(cx + 2.8, cy + 2.8); ctx.moveTo(cx + 2.8, cy - 2.8); ctx.lineTo(cx - 2.8, cy + 2.8); ctx.stroke(); }
    else { ctx.moveTo(cx - 4.6, cy + 0.4); ctx.lineTo(cx, cy - 4); ctx.lineTo(cx + 4.6, cy + 0.4); ctx.lineTo(cx + 3, cy + 0.4); ctx.lineTo(cx + 3, cy + 4); ctx.lineTo(cx - 3, cy + 4); ctx.lineTo(cx - 3, cy + 0.4); ctx.closePath(); ctx.fill(); }
    start += ICON + 3;
  }
  ctx.fillStyle = text;
  ctx.fillText(chip.text, start, top + h / 2 + 1);
}
