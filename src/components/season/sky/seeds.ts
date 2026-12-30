import { animate } from "../sparks";
import { behindText, between, motes, type SkyScene } from "./kit";

/** Dandelion seeds on the evening breeze, from left to right. */
const seeds: SkyScene = (canvas, reduced) => {
  const flying = motes(26, 7, 20, () => ({ r: between(3.5, 7) }));
  let time = 0, still = "";
  return animate(canvas, (ctx, width, height, dt) => {
    if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
    time += dt;
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    for (const seed of flying.slice(0, width < 640 ? 13 : flying.length)) {
      const { r, phase } = seed, t = reduced ? 0 : time;
      if (!reduced) { seed.x += (seed.v * (1 + 0.5 * Math.sin(t * 0.3 + phase)) * dt) / width; seed.y += (Math.sin(t * 0.5 + phase) * 5 * dt) / height; if (seed.x > 1.05) { seed.x = -0.05; seed.y = Math.random() * 0.8; } }
      ctx.save();
      ctx.globalAlpha = 0.85 * behindText(width, seed.x);
      ctx.translate(seed.x * width, seed.y * height * 0.82);
      ctx.rotate(0.35 + Math.sin(t * 0.7 + phase) * 0.3);
      ctx.strokeStyle = "#fffbe6"; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(0, r * 1.5); ctx.lineTo(0, 0);
      for (let i = -4; i <= 4; i++) { ctx.moveTo(0, 0); ctx.lineTo(Math.sin(i * 0.3) * r, -Math.cos(i * 0.3) * r); }
      ctx.stroke();
      ctx.fillStyle = "#f0d9a0"; ctx.beginPath(); ctx.ellipse(0, r * 1.7, 0.8, 1.7, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
  });
};
export default seeds;
