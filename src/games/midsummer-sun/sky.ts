import { createSeededRandom } from "@/lib/random";
import { css, mixRgb, type Light } from "./light";

/** Everything behind the land. It is painted last and slipped in under it, so the nearest thing comes first. */

const TAU = Math.PI * 2;
interface Cloud { x: number; y: number; size: number; pace: number; puffs: readonly [number, number, number][] }

const { clouds, stars } = (() => {
  const random = createSeededRandom("midsummer-sky"), between = (a: number, b: number) => a + random() * (b - a);
  const shapes: readonly (readonly [number, number, number][])[] = [
    [[-0.52, -0.1, 0.2], [-0.24, -0.24, 0.27], [0.1, -0.32, 0.32], [0.4, -0.17, 0.24], [0.62, -0.08, 0.14]],
    [[-0.4, -0.1, 0.18], [-0.1, -0.25, 0.28], [0.26, -0.16, 0.24], [0.5, -0.07, 0.13]],
    [[-0.6, -0.08, 0.15], [-0.34, -0.2, 0.24], [0, -0.17, 0.22], [0.26, -0.26, 0.26], [0.56, -0.1, 0.18]],
  ];
  return {
    clouds: ([[-1.02, 0.7, 0.42, 0], [0.86, 0.5, 0.5, 1], [-2.15, 0.44, 0.52, 2], [2.2, 0.72, 0.44, 0], [0.1, 0.86, 0.3, 1], [3.1, 0.4, 0.5, 2], [-3.2, 0.78, 0.4, 1]] as const).map(([x, y, size, shape]): Cloud => ({ x, y, size, pace: between(0.4, 1), puffs: shapes[shape] })),
    stars: Array.from({ length: 90 }, () => ({ x: between(-1, 1), y: between(0, 1) ** 1.3, size: between(0.5, 1.5), beat: between(0, TAU) })),
  };
})();

export interface SkyView {
  width: number; middle: number; horizon: number; radius: number;
  light: Light;
  /** Centre of the sun in pixels, its radius and how far its rays reach out, 0 to 1; null where it never rises. */
  sun: { x: number; y: number; size: number; rays: number } | null;
  /** Seconds, for drifting clouds and turning rays. */
  time: number;
  /** Southern lights over a place in the polar night, 0 to 1. */
  aurora: number;
}

export function drawSky(ctx: CanvasRenderingContext2D, view: SkyView) {
  const { width, middle, horizon, radius: R, light, sun, time } = view;
  ctx.globalCompositeOperation = "destination-over";
  if (sun) drawSun(ctx, sun, light, time);
  if (sun) {
    const reach = sun.size * 5.2, shine = ctx.createRadialGradient(sun.x, sun.y, sun.size * 0.6, sun.x, sun.y, reach);
    shine.addColorStop(0, css(light.shine, 0.85));
    shine.addColorStop(0.35, css(light.shine, 0.34));
    shine.addColorStop(1, css(light.shine, 0));
    ctx.fillStyle = shine;
    ctx.fillRect(sun.x - reach, sun.y - reach, reach * 2, reach * 2);
  }
  // Clouds of white paper with a shaded belly.
  const warm = Math.min(1, light.gold + light.dark), top = css(mixRgb(mixRgb([255, 255, 255], light.low, 0.1 + warm * 0.25), light.middle, light.dark * 0.6)), belly = css(mixRgb(mixRgb([255, 255, 255], light.low, 0.35 + warm * 0.4), light.middle, 0.35 + light.dark * 0.5));
  const span = Math.max(3.4, width / R / 2 + 0.8);
  for (const cloud of clouds) {
    const drift = ((((cloud.x + time * 0.006 * cloud.pace + span) % (span * 2)) + span * 2) % (span * 2)) - span;
    const x = middle + drift * R, y = horizon - (cloud.y + 0.32) * R * 1.05, size = cloud.size * R;
    const puffs = (grow: number, dy: number) => {
      ctx.beginPath();
      for (const [px, py, pr] of cloud.puffs) { ctx.moveTo(x + (px + pr * grow) * size, y + (py + dy) * size); ctx.arc(x + px * size, y + (py + dy) * size, pr * grow * size, 0, TAU); }
      const first = cloud.puffs[0], last = cloud.puffs[cloud.puffs.length - 1];
      ctx.roundRect(x + (first[0] - 0.1) * size, y + (dy - 0.12) * size, (last[0] - first[0] + 0.2) * size, 0.14 * size, 0.07 * size);
    };
    ctx.save();
    // The upper paper is drawn first because it lies in front.
    puffs(0.9, -0.035);
    ctx.fillStyle = top;
    ctx.fill();
    puffs(1, 0);
    ctx.fillStyle = belly;
    ctx.fill();
    ctx.restore();
  }
  if (light.dark > 0.72) {
    const strength = (light.dark - 0.72) / 0.28;
    for (const star of stars) {
      ctx.globalAlpha = strength * (0.55 + 0.45 * Math.sin(time * 1.3 + star.beat));
      ctx.fillStyle = "#fffbe8";
      ctx.beginPath();
      ctx.arc(middle + star.x * width * 0.52, horizon * (0.02 + star.y * 0.86), star.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (view.aurora > 0) drawAurora(ctx, view, strength * view.aurora);
  }
  const sky = ctx.createLinearGradient(0, Math.min(0, horizon - R * 1.4), 0, horizon);
  sky.addColorStop(0, css(light.high));
  sky.addColorStop(0.6, css(light.middle));
  sky.addColorStop(1, css(light.low));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + R);
  ctx.globalCompositeOperation = "source-over";
}

/** A sun cut from paper: a disc on two wreaths of rays. */
function drawSun(ctx: CanvasRenderingContext2D, { x, y, size, rays: reach }: { x: number; y: number; size: number; rays: number }, light: Light, time: number) {
  ctx.beginPath();
  ctx.arc(x - size * 0.05, y - size * 0.05, size * 0.72, 0, TAU);
  ctx.fillStyle = css(mixRgb(light.sun, [255, 255, 255], 0.38));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, size * 0.86, 0, TAU);
  ctx.fillStyle = css(light.sun);
  ctx.fill();
  // Low over the horizon the sun is a plain red ball.
  if (reach <= 0.02) return;
  const rays = (count: number, long: number, half: number, turn: number, color: string) => {
    ctx.beginPath();
    for (let index = 0; index < count; index++) {
      const angle = turn + (index * TAU) / count;
      ctx.moveTo(x + Math.cos(angle - half) * size * 0.8, y + Math.sin(angle - half) * size * 0.8);
      ctx.lineTo(x + Math.cos(angle) * size * (0.8 + (long - 0.8) * reach), y + Math.sin(angle) * size * (0.8 + (long - 0.8) * reach));
      ctx.lineTo(x + Math.cos(angle + half) * size * 0.8, y + Math.sin(angle + half) * size * 0.8);
      ctx.closePath();
    }
    ctx.fillStyle = color;
    ctx.fill();
  };
  rays(16, 1.32, 0.17, time * 0.05, css(mixRgb(light.sun, [255, 255, 255], 0.2)));
  rays(16, 1.5, 0.16, time * 0.05 + TAU / 32, css(mixRgb(light.sun, [255, 120, 60], 0.18), 0.92));
}

function drawAurora(ctx: CanvasRenderingContext2D, { width, horizon, radius: R, time }: SkyView, strength: number) {
  for (const [shift, color, height] of [[0, "120,240,200", 0.95], [1.7, "150,170,255", 0.7]] as const) {
    ctx.beginPath();
    const base = (x: number) => horizon - R * (0.95 + shift * 0.2 + 0.16 * Math.sin(x / R * 1.3 + shift * 2 + time * 0.12) + 0.07 * Math.sin(x / R * 3.1 + time * 0.2));
    for (let x = -10; x <= width + 14; x += 14) ctx.lineTo(x, base(x));
    for (let x = width + 14; x >= -10; x -= 14) ctx.lineTo(x, base(x) - R * height * (0.7 + 0.3 * Math.sin(x / R * 2.3 + shift + time * 0.15)));
    ctx.closePath();
    const fade = ctx.createLinearGradient(0, horizon - R * 0.8, 0, horizon - R * 2.1);
    fade.addColorStop(0, `rgba(${color},0)`);
    fade.addColorStop(0.18, `rgba(${color},${0.42 * strength})`);
    fade.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = fade;
    ctx.fill();
  }
}
