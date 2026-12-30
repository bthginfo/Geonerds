import type { Spot } from "@/games/jigsaw/region";
import { sheetShape, type Face, type GhostShape } from "./outline";

/** Draws one ghost on a canvas. Everything about its body is given in units of its longer side. */

export type Mood = "longing" | "startled" | "sad" | "glad" | "asleep";

export interface Pose {
  /** Screen position of its middle and the length of a unit in pixels. */
  x: number;
  y: number;
  px: number;
  /** Seconds, for everything that moves by itself. */
  time: number;
  /** 0 holds still, 1 waves freely. */
  wave: number;
  /** 0 is a bed sheet, 1 the outline of its country. */
  form: number;
  alpha: number;
  mood: Mood;
  /** Where it looks: -1 to 1 to the right and down. */
  gaze: Spot;
  /** Share of warm light inside. */
  warm: number;
  /** Which of its countries are found; they glow in its body. */
  found?: ReadonlySet<string>;
  /** Shows where it broke apart. */
  seams?: boolean;
  /** Sideways lean while it flies. */
  lean?: number;
  /** Eyelids: 0 open, 1 closed. */
  blink?: number;
  /** Where its face will sleep, and how much of the way there is done. */
  bed?: { face: Face; share: number };
}

const INK = "#1c1147";
const SHEET = sheetShape();

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const between = (a: Face, b: Face, t: number): Face => ({ at: [lerp(a.at[0], b.at[0], t), lerp(a.at[1], b.at[1], t)], room: lerp(a.room, b.room, t) });

/** A closed line through the middles of its edges: round everywhere. */
function trace(ctx: CanvasRenderingContext2D | Path2D, points: readonly Spot[]) {
  const last = points[points.length - 1];
  let [px, py] = points[0];
  ctx.moveTo((last[0] + px) / 2, (last[1] + py) / 2);
  for (let i = 1; i <= points.length; i++) {
    const [x, y] = points[i % points.length];
    ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
    px = x; py = y;
  }
  ctx.closePath();
}

interface Body { rings: Spot[][]; top: number; height: number; faces: Face[] }

/** The shape between sheet and country. */
function bodyOf(shape: GhostShape | null, form: number): Body {
  if (!shape || form <= 0) return { rings: SHEET.rings, top: -SHEET.height / 2, height: SHEET.height, faces: SHEET.faces };
  if (form >= 1) return { rings: shape.rings, top: -shape.height / 2, height: shape.height, faces: shape.faces };
  const [sheet] = SHEET.rings, [main, ...islands] = shape.rings;
  const height = lerp(SHEET.height, shape.height, form), [from] = SHEET.faces, [to] = shape.faces;
  return {
    rings: [main.map(([x, y], i): Spot => [lerp(sheet[i][0], x, form), lerp(sheet[i][1], y, form)]), ...(form > 0.7 ? islands : [])],
    top: -height / 2, height,
    faces: [between(from, to, form)],
  };
}

const glows = new WeakMap<object, HTMLCanvasElement[]>();
const GLOW_PX = 220, GLOW_UNIT = 120;

/** Soft light around the body, blurred once: cold when it wanders, warm when it is home. */
function glowOf(key: object, rings: readonly Spot[][]): HTMLCanvasElement[] {
  const known = glows.get(key);
  if (known) return known;
  const made = ["#a78dff", "#ffb04a"].map((color) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = GLOW_PX;
    const ctx = canvas.getContext("2d")!;
    ctx.shadowColor = color;
    // The body itself stays outside the picture; only its blurred shadow falls into it.
    ctx.shadowOffsetX = GLOW_PX * 2;
    for (const blur of [34, 14]) {
      ctx.shadowBlur = blur;
      ctx.beginPath();
      for (const ring of rings) trace(ctx, ring.map(([x, y]): Spot => [GLOW_PX / 2 + x * GLOW_UNIT - GLOW_PX * 2, GLOW_PX / 2 + y * GLOW_UNIT]));
      ctx.fill();
    }
    return canvas;
  });
  glows.set(key, made);
  return made;
}

export function drawGhost(ctx: CanvasRenderingContext2D, shape: GhostShape | null, pose: Pose) {
  if (pose.alpha <= 0.01 || pose.px < 2) return;
  const { x, y, px, time, wave } = pose;
  const body = bodyOf(shape, pose.form), warm = clamp01(pose.warm), lean = pose.lean ?? 0;
  /** The lower a point lies, the more it flutters. */
  const place = ([lx, ly]: Spot, late = 0): Spot => {
    const depth = clamp01((ly - body.top) / body.height), hem = depth * depth;
    const t = time - late * 0.42, sway = wave * hem;
    return [
      x + (lx + sway * 0.042 * Math.sin(ly * 9 - t * 2.3) - lean * hem * 0.3) * px,
      y + (ly + sway * 0.034 * Math.sin(lx * 14 - t * 2.9) + late * 0.046 * hem * wave) * px,
    ];
  };
  const outline = (late = 0) => { ctx.beginPath(); for (const ring of body.rings) trace(ctx, ring.map((point) => place(point, late))); };
  const top = y + body.top * px, bottom = top + body.height * px;

  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  const all = ctx.globalAlpha * pose.alpha;

  const [cold, gold] = glowOf(pose.form >= 0.5 && shape ? shape : SHEET, pose.form >= 0.5 && shape ? shape.rings : SHEET.rings);
  const glow = (GLOW_PX / GLOW_UNIT) * px, pulse = 0.86 + 0.14 * Math.sin(time * 1.7) * wave;
  ctx.globalAlpha = all * 0.8 * pulse * (1 - warm);
  if (warm < 1) ctx.drawImage(cold, x - glow / 2, y - glow / 2, glow, glow);
  ctx.globalAlpha = all * 0.95 * pulse * warm;
  if (warm > 0) ctx.drawImage(gold, x - glow / 2, y - glow / 2, glow, glow);

  // Three late copies behind it, like mist that cannot keep up.
  if (wave > 0) for (const late of [3, 2, 1]) {
    ctx.globalAlpha = all * (0.26 - late * 0.055) * wave;
    ctx.fillStyle = warm > 0.5 ? "#ffd79a" : "#b9a6ff";
    outline(late);
    ctx.fill();
  }

  ctx.globalAlpha = all;
  const cloth = ctx.createLinearGradient(x - px * 0.12, top, x + px * 0.12, bottom);
  cloth.addColorStop(0, "rgba(253,251,255,.98)");
  cloth.addColorStop(0.42, "rgba(226,216,255,.93)");
  cloth.addColorStop(0.78, "rgba(178,158,250,.78)");
  cloth.addColorStop(1, "rgba(134,110,236,.5)");
  outline();
  ctx.fillStyle = cloth;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Light from the upper left: a bright and a shaded crescent inside the edge.
  const shift = px * 0.024;
  for (const [dx, dy, color] of [[1, 1.15, "rgba(255,255,255,.75)"], [-1, -1.05, "rgba(98,72,205,.3)"]] as const) {
    outline();
    ctx.moveTo(x, y);
    for (const ring of body.rings) trace(ctx, ring.map((point) => { const [sx, sy] = place(point); return [sx + dx * shift, sy + dy * shift]; }));
    ctx.fillStyle = color;
    ctx.fill("evenodd");
  }

  if (warm > 0 && (!shape || pose.form < 0.5)) {
    // A sheet fills with light from its hem.
    const level = lerp(bottom + px * 0.03, top - px * 0.03, warm);
    const amber = ctx.createLinearGradient(0, level, 0, bottom);
    amber.addColorStop(0, "rgba(255,226,150,.96)"); amber.addColorStop(1, "rgba(255,170,66,.92)");
    ctx.fillStyle = amber;
    ctx.beginPath(); ctx.moveTo(x - px, bottom + px * 0.2);
    for (let i = 0; i <= 24; i++) ctx.lineTo(x - px * 0.6 + (px * 1.2 * i) / 24, level + Math.sin(i * 0.9 + time * 2.4) * px * 0.012 * wave);
    ctx.lineTo(x + px, bottom + px * 0.2); ctx.closePath(); ctx.fill();
  }
  if (shape && pose.form >= 0.5) {
    const amber = ctx.createLinearGradient(0, top, 0, bottom);
    amber.addColorStop(0, "#fff0bf"); amber.addColorStop(0.55, "#ffcf6e"); amber.addColorStop(1, "#ffa63f");
    if (pose.found?.size && warm < 1) {
      ctx.beginPath();
      for (const code of pose.found) for (const ring of shape.pieces.get(code) ?? []) trace(ctx, ring.map((point) => place(point)));
      ctx.fillStyle = amber; ctx.fill();
      ctx.strokeStyle = "rgba(255,246,214,.9)"; ctx.lineWidth = Math.max(1, px * 0.007); ctx.stroke();
    }
    if (warm > 0) { ctx.globalAlpha = all * warm; outline(); ctx.fillStyle = amber; ctx.fill(); ctx.globalAlpha = all; }
  }
  ctx.restore();

  if (shape && pose.seams && pose.form > 0.9) {
    ctx.beginPath();
    for (const seam of shape.seams) seam.forEach((point, i) => { const [sx, sy] = place(point); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
    ctx.strokeStyle = "rgba(86,62,184,.62)";
    ctx.lineWidth = Math.max(1, px * 0.0075);
    ctx.setLineDash([px * 0.02, px * 0.02]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const rim = ctx.createLinearGradient(x - px * 0.45, top, x + px * 0.35, bottom);
  rim.addColorStop(0, "rgba(255,255,255,.95)"); rim.addColorStop(0.55, "rgba(232,224,255,.7)"); rim.addColorStop(1, "rgba(190,172,255,.32)");
  outline();
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(1, px * 0.009);
  ctx.stroke();

  const { bed } = pose, faces = bed ? body.faces.map((face) => between(face, bed.face, bed.share)) : body.faces;
  for (const face of faces) drawFace(ctx, place(face.at), faceSize(face, px), pose);
  ctx.restore();
}

/** Narrow countries get a face that is a little too wide for them: better than eyes nobody can see. */
export const faceSize = ({ room }: Face, px: number) => Math.min(px * 0.21, Math.max(8, px * 0.105, room * px * 0.82));

/** Eyes, brows, cheeks and mouth around a point; `u` is the measure of the face. */
export function drawFace(ctx: CanvasRenderingContext2D, [fx, fy]: Spot, u: number, { mood, gaze, blink = 0, time, wave }: Pick<Pose, "mood" | "gaze" | "blink" | "time" | "wave">) {
  const [gx, gy] = gaze, x = fx + gx * u * 0.12, y = fy - u * 0.08 + gy * u * 0.09;
  const closed = mood === "glad" || mood === "asleep", wide = mood === "startled";
  ctx.lineCap = "round";
  ctx.fillStyle = mood === "glad" || mood === "asleep" ? "rgba(255,120,140,.5)" : "rgba(255,132,170,.36)";
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + side * u * 0.86, y + u * 0.36, u * 0.17, u * 0.105, 0, 0, Math.PI * 2); ctx.fill(); }

  for (const side of [-1, 1]) {
    const ex = x + side * u * 0.47, ey = y;
    if (closed) {
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.4, u * 0.11);
      ctx.beginPath();
      if (mood === "glad") ctx.arc(ex, ey + u * 0.12, u * 0.2, Math.PI * 1.12, Math.PI * 1.88);
      else ctx.arc(ex, ey - u * 0.1, u * 0.2, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
      continue;
    }
    const rx = u * (wide ? 0.25 : 0.205), ry = Math.max(u * 0.03, u * (wide ? 0.36 : 0.31) * (1 - blink));
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    if (blink < 0.5) {
      // The gleam wanders inside the eye: that is what shows where it looks.
      const r = u * (wide ? 0.07 : 0.1);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(ex + gx * (rx - r * 0.95), ey + gy * (ry - r * 1.05) - u * 0.02, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(190,170,255,.75)";
      ctx.beginPath(); ctx.arc(ex - gx * rx * 0.4 + u * 0.03, ey - gy * ry * 0.3 + ry * 0.5, r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    if (mood === "longing" || mood === "sad") {
      // Brows that rise towards the middle: a little homesick.
      ctx.strokeStyle = "rgba(28,17,71,.72)"; ctx.lineWidth = Math.max(1.1, u * 0.07);
      ctx.beginPath(); ctx.moveTo(ex - side * u * 0.17, y - u * 0.56); ctx.quadraticCurveTo(ex + side * u * 0.02, y - u * 0.52, ex + side * u * 0.2, y - u * (mood === "sad" ? 0.38 : 0.42)); ctx.stroke();
    }
  }

  const my = y + u * 0.47;
  ctx.strokeStyle = ctx.fillStyle = INK;
  ctx.lineWidth = Math.max(1.3, u * 0.085);
  ctx.beginPath();
  if (mood === "startled") { ctx.ellipse(x, my + u * 0.06, u * 0.11, u * 0.16, 0, 0, Math.PI * 2); ctx.fill(); }
  else if (mood === "sad") { ctx.arc(x, my + u * 0.2, u * 0.17, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); }
  else if (mood === "glad") {
    ctx.moveTo(x - u * 0.24, my - u * 0.06); ctx.quadraticCurveTo(x, my + u * 0.02, x + u * 0.24, my - u * 0.06);
    ctx.quadraticCurveTo(x + u * 0.16, my + u * 0.27, x, my + u * 0.27); ctx.quadraticCurveTo(x - u * 0.16, my + u * 0.27, x - u * 0.24, my - u * 0.06);
    ctx.fill();
    ctx.fillStyle = "#ff8fa3"; ctx.beginPath(); ctx.ellipse(x, my + u * 0.2, u * 0.1, u * 0.055, 0, 0, Math.PI * 2); ctx.fill();
  } else if (mood === "asleep") { ctx.arc(x, my - u * 0.1, u * 0.13, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke(); }
  else {
    const hum = 1 + 0.12 * Math.sin(time * 1.3) * wave;
    ctx.ellipse(x, my + u * 0.02, u * 0.085 * hum, u * 0.075 * hum, 0, 0, Math.PI * 2); ctx.fill();
  }
}
