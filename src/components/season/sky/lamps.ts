import { animate } from "../sparks";
import { between, type SkyScene } from "./kit";

/** Where the wick is on the lamp in /season/diwali-lamps.svg (120 by 106). */
const LAMP = { width: 120, height: 106, x: 104, y: 25 };

/** Flames on the clay lamps of the step, and sparks that rise from them. */
const lamps: SkyScene = (canvas, reduced) => {
  const flicker = Array.from({ length: 40 }, () => Math.random() * 9);
  let sparks: { x: number; y: number; v: number; phase: number; age: number; life: number }[] = [], time = 0, wait = 0, seen = "", step = 0;
  return animate(canvas, (ctx, width, height, dt) => {
    const size = `${width}x${height}`;
    if (size !== seen) { seen = size; step = parseFloat(getComputedStyle(canvas.parentElement!, "::before").height) || 0; } else if (reduced) return;
    time += dt; wait -= dt;
    ctx.clearRect(0, 0, width, height);
    if (!step) return;
    const scale = step / LAMP.height, tile = LAMP.width * scale, y = height + 2 - step + LAMP.y * scale, first = Math.floor(-width / 2 / tile - 0.5), wicks: number[] = [];
    for (let k = first; k < -first + 1; k++) wicks.push(width / 2 + (k - 0.5) * tile + LAMP.x * scale);
    ctx.globalCompositeOperation = "lighter";
    wicks.forEach((x, i) => {
      const seed = flicker[(i * 7) % flicker.length], breath = reduced ? 1 : 1 + 0.09 * Math.sin(time * 7 + seed * 3) + 0.06 * Math.sin(time * 17 + seed), lean = reduced ? 0 : Math.sin(time * 2.3 + seed * 2) * 2.2 * scale, r = 64 * scale * breath;
      const glow = ctx.createRadialGradient(x, y - 9 * scale, 0, x, y - 9 * scale, r);
      glow.addColorStop(0, "rgba(255,190,90,.6)"); glow.addColorStop(0.35, "rgba(255,150,50,.2)"); glow.addColorStop(1, "rgba(255,120,30,0)");
      ctx.fillStyle = glow; ctx.fillRect(x - r, y - 9 * scale - r, r * 2, r * 2);
      for (const [color, k] of [["#ff8a1c", 1], ["#ffd45c", 0.66], ["#fff8dc", 0.36]] as const) {
        const h = 27 * scale * breath * k, w = 6.6 * scale * k;
        ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + lean * k, y - h); ctx.bezierCurveTo(x + w * 0.7 + lean * 0.5, y - h * 0.55, x + w * 1.25, y - h * 0.2, x, y + 1.5 * scale); ctx.bezierCurveTo(x - w * 1.25, y - h * 0.2, x - w * 0.7 + lean * 0.5, y - h * 0.55, x + lean * k, y - h); ctx.fill();
      }
    });
    if (!reduced && wait <= 0) { wait = between(0.12, 0.4); sparks.push({ x: wicks[Math.floor(Math.random() * wicks.length)], y: y - 22 * scale, v: between(26, 60), phase: Math.random() * 7, age: 0, life: between(2.2, 4.6) }); }
    for (const spark of sparks) {
      spark.age += dt; const t = spark.age / spark.life; if (t >= 1) continue;
      ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.1)) * 0.9; ctx.fillStyle = "#ffd98a";
      ctx.beginPath(); ctx.arc(spark.x + Math.sin(time * 1.4 + spark.phase) * 10 * t, spark.y - spark.v * spark.age, 1.5 * (1 - t * 0.5), 0, 7); ctx.fill();
    }
    sparks = sparks.filter((spark) => spark.age < spark.life);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  });
};
export default lamps;
