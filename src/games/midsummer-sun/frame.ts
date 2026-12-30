import type { Shot } from "./film";
import { halfAngle, hoopPoint, SUN_SIZE, sunOnHoop, type Hoop } from "./hoop";
import { drawScenery, type Scenery } from "./scenery";
import { drawSky } from "./sky";
import type { Still } from "./still";
import { drawWreath, HOURS, wreathBox, type WreathPictures } from "./wreath";

/** Puts one picture together: land, sky and wreath, and what the player holds on to. */

export interface Pane {
  /** The part of the canvas it may paint. */
  clip: readonly [number, number] | null;
  width: number; height: number;
  /** Middle of the wreath and of the land. */
  x: number; land: number;
  horizon: number;
  scenery: Scenery; pictures: WreathPictures;
  shot: Shot;
  time: number;
  aurora: number;
  still: Still;
  /** Names what the wreath shows as long as it does not change. */
  state: string | null;
}

export function paintPane(ctx: CanvasRenderingContext2D, { clip, width, height, x, land, horizon, scenery, pictures, shot, time, aurora, still, state }: Pane) {
  const { radius: R } = pictures, { hoop, light } = shot;
  // In a true polar day the sun never touches the ground; in every other picture it sinks behind it.
  const spot = shot.sun === null ? null : sunOnHoop(hoop, shot.sun, hoop.level < 1);
  const visible = spot !== null && spot.y < SUN_SIZE * 1.6;
  ctx.save();
  if (clip) { ctx.beginPath(); ctx.rect(clip[0], 0, clip[1] - clip[0], height); ctx.clip(); }
  drawScenery(ctx, scenery, { middle: land, horizon, bottom: height, light, sun: visible ? { x: x + spot.x * R, height: -spot.y } : null, time });
  drawSky(ctx, { width, middle: land, horizon, radius: R, light, sun: visible ? { x: x + spot.x * R, y: horizon + spot.y * R, size: SUN_SIZE * R, rays: spot.rays } : null, time, aurora });
  ctx.translate(x, horizon);
  const wreath = (on: CanvasRenderingContext2D) => drawWreath(on, pictures, hoop, { lit: shot.lit, open: Array.from({ length: HOURS }, (_, index) => shot.open(index)) });
  if (state === null) wreath(ctx);
  else {
    const { left, top, width: wide, height: high } = wreathBox(hoop);
    still.draw(ctx, state, { left: left * R, top: top * R, width: wide * R, height: high * R }, wreath);
  }
  ctx.restore();
}

const TAU = Math.PI * 2;
const PAPER = "#fffdf6", INK = "#2b3a78";

function disc(ctx: CanvasRenderingContext2D, size: number, lift: number) {
  ctx.save();
  ctx.shadowColor = "rgba(24,30,82,0.45)";
  ctx.shadowBlur = lift * 2.2 * ctx.getTransform().a;
  ctx.shadowOffsetY = lift * ctx.getTransform().a;
  ctx.beginPath();
  ctx.arc(0, 0, size, 0, TAU);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.restore();
}

/** The two handles where the wreath meets the horizon, each with a hint which ways it turns. */
export function paintHandles(ctx: CanvasRenderingContext2D, minutes: number, x: number, horizon: number, R: number, held: boolean) {
  const half = halfAngle(minutes), size = Math.max(15, R * 0.112) * (held ? 1.12 : 1);
  for (const side of half < 0.02 || half > Math.PI - 0.02 ? [1] : [1, -1]) {
    ctx.save();
    ctx.translate(x + side * Math.sin(half) * R, horizon);
    disc(ctx, size, held ? 4 : 2.5);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.86, 0, TAU);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(43,58,120,0.22)";
    ctx.stroke();
    // Along the ring at this place.
    ctx.rotate(half * side);
    ctx.lineWidth = Math.max(2.2, size * 0.16);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.beginPath();
    for (const way of [-1, 1]) { ctx.moveTo(way * size * 0.22, -size * 0.3); ctx.lineTo(way * size * 0.54, 0); ctx.lineTo(way * size * 0.22, size * 0.3); }
    ctx.stroke();
    ctx.restore();
  }
}

/** Two clothes-pegs stay where the player let go, so that guess and truth can be compared. */
export function paintPegs(ctx: CanvasRenderingContext2D, guess: number, hoop: Hoop, x: number, horizon: number, R: number) {
  const half = halfAngle(guess), long = Math.max(17, R * 0.145), wide = long * 0.2, scale = ctx.getTransform().a;
  for (const side of half < 0.02 || half > Math.PI - 0.02 ? [1] : [1, -1]) {
    const hour = half * side, point = hoopPoint(hoop, hour);
    ctx.save();
    ctx.translate(x + point.x * R, horizon + point.y * R);
    // Across the wreath, with its handles pointing outwards.
    ctx.rotate(Math.atan2(hoop.slope * Math.sin(hour), hoop.way * Math.cos(hour)) + (hoop.way < 0 ? Math.PI : 0));
    ctx.shadowColor = "rgba(24,30,82,0.5)";
    ctx.shadowBlur = 4 * scale;
    ctx.shadowOffsetY = 1.5 * scale;
    for (const leg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(leg * wide * 0.1, long);
      ctx.lineTo(leg * wide * 1.05, long * 0.94);
      ctx.lineTo(leg * wide * 1.25, -long * 0.2);
      ctx.lineTo(leg * wide * 1.75, -long);
      ctx.lineTo(leg * wide * 0.75, -long);
      ctx.lineTo(leg * wide * 0.08, -long * 0.25);
      ctx.closePath();
      ctx.fillStyle = leg < 0 ? "#ffe9bf" : "#f3d199";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#a8763a";
      ctx.stroke();
    }
    // The spring.
    ctx.lineWidth = Math.max(1.6, long * 0.09);
    ctx.strokeStyle = "#76809f";
    ctx.beginPath();
    ctx.moveTo(-wide * 1.45, -long * 0.12);
    ctx.lineTo(wide * 1.45, -long * 0.12);
    ctx.moveTo(-wide * 1.45, long * 0.04);
    ctx.lineTo(wide * 1.45, long * 0.04);
    ctx.stroke();
    ctx.restore();
  }
}

/** The strip of white paper between two halves. */
export function paintSeam(ctx: CanvasRenderingContext2D, x: number, height: number) {
  ctx.save();
  ctx.shadowColor = "rgba(24,30,82,0.4)";
  ctx.shadowBlur = 5 * ctx.getTransform().a;
  ctx.fillStyle = PAPER;
  ctx.fillRect(x - 2.5, -10, 5, height + 20);
  ctx.restore();
}

const PETALS = ["#fffdf6", "#ffd84f", "#6f8df0", "#ff9ec4", "#fffdf6", "#b7a2f2"];

/** Petals that rain from the wreath after an exact hit. Where they are depends on time alone. */
export function paintPetals(ctx: CanvasRenderingContext2D, seconds: number, x: number, y: number, R: number) {
  if (seconds < 0 || seconds > 2.6) return;
  // Fixed fractions instead of chance: the same shower every time costs nothing to remember.
  const part = (index: number, factor: number) => { const value = index * factor; return value - Math.floor(value); };
  for (let index = 0; index < 72; index++) {
    const angle = part(index, 0.618) * TAU, late = part(index, 0.377) * 0.35, t = seconds - late;
    if (t < 0) continue;
    const speed = R * (0.5 + part(index, 0.271) * 1.1), spin = 3 + part(index, 0.733) * 5, size = R * (0.032 + part(index, 0.911) * 0.026);
    const slow = 1 - Math.exp(-t * 2.4), px = x + Math.sin(angle) * (R + speed * slow * 0.55) + Math.sin(t * 2.6 + index) * R * 0.05, py = y - Math.cos(angle) * (R + speed * slow * 0.45) - speed * 0.35 * slow + R * 0.42 * t * t;
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, (2.5 - seconds) * 1.6));
    ctx.translate(px, py);
    ctx.rotate(angle + t * spin * 0.6);
    ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * spin)));
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.quadraticCurveTo(0, -size * 1.1, size * 1.3, 0);
    ctx.quadraticCurveTo(0, size * 1.1, -size, 0);
    ctx.fillStyle = PETALS[index % PETALS.length];
    ctx.fill();
    ctx.restore();
  }
}

/** Flowers of the hours that are open: for sounds that follow the light. */
export const bloomed = (shot: Shot) => { let count = 0; for (let index = 0; index < HOURS; index++) if (shot.open(index) >= 0.5) count++; return count; };

