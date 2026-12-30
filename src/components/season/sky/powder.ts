import { animate } from "../sparks";
import { behindText, between, motes, type SkyScene } from "./kit";

const COLORS = ["#ff2e8a", "#ffb400", "#1fd08a", "#2fb8ff", "#a06bff", "#ff6a2e"];
interface Grain { x: number; y: number; vx: number; vy: number; r: number; life: number; age: number }
interface Puff { color: string; grains: Grain[] }

/** Coloured dust in the air, and a cloud of powder wherever the hero is touched. */
const powder: SkyScene = (canvas, reduced) => {
  const dust = motes(56, 4, 15, (i) => ({ r: between(0.8, 2.2), color: COLORS[i % COLORS.length] }));
  let puffs: Puff[] = [], thrown = Math.floor(Math.random() * COLORS.length), time = 0, still = "";
  const stage = canvas.parentElement;
  const throwPowder = (event: PointerEvent) => {
    if (reduced || puffs.length > 5) return;
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    puffs.push({ color: COLORS[thrown++ % COLORS.length], grains: Array.from({ length: 90 }, () => { const angle = Math.random() * Math.PI * 2, speed = 20 + Math.random() ** 0.6 * 230; return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30, r: Math.random() < 0.3 ? between(7, 17) : between(0.8, 2.6), life: between(0.9, 1.9), age: 0 }; }) });
  };
  stage?.addEventListener("pointerdown", throwPowder);
  const stop = animate(canvas, (ctx, width, height, dt) => {
    if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
    time += dt;
    ctx.clearRect(0, 0, width, height);
    for (const mote of dust.slice(0, width < 640 ? 30 : dust.length)) {
      mote.y += (mote.v * dt) / height; if (mote.y > 1.03) { mote.y = -0.03; mote.x = Math.random(); }
      ctx.globalAlpha = 0.8 * behindText(width, mote.x); ctx.fillStyle = mote.color;
      ctx.beginPath(); ctx.arc(mote.x * width + Math.sin(time * 0.6 + mote.phase) * 12, mote.y * height, mote.r, 0, 7); ctx.fill();
    }
    for (const { color, grains } of puffs) {
      ctx.fillStyle = color;
      for (const grain of grains) {
        grain.age += dt; if (grain.age >= grain.life) continue;
        const drag = Math.exp(-3.4 * dt), t = grain.age / grain.life; grain.vx *= drag; grain.vy = grain.vy * drag + 26 * dt; grain.x += grain.vx * dt; grain.y += grain.vy * dt;
        ctx.globalAlpha = (grain.r > 4 ? 0.2 : 0.9) * (1 - t) ** 0.8;
        ctx.beginPath(); ctx.arc(grain.x, grain.y, grain.r * (grain.r > 4 ? 1 + t * 1.5 : 1), 0, 7); ctx.fill();
      }
    }
    puffs = puffs.filter(({ grains }) => grains.some((grain) => grain.age < grain.life));
    ctx.globalAlpha = 1;
  });
  return () => { stage?.removeEventListener("pointerdown", throwPowder); stop(); };
};
export default powder;
