import { animate } from "../sparks";
import { behindText, between, type SkyScene } from "./kit";

function drawBat(ctx: CanvasRenderingContext2D, s: number, flap: number) {
  // Wings go up and down, the body moves against them.
  const tip = -flap * 11, mid = -flap * 5;
  ctx.beginPath(); ctx.moveTo(0, -4 + flap * 2); ctx.lineTo(-2.4, -9 + flap * 2); ctx.lineTo(-4.4, -4 + flap * 2);
  ctx.quadraticCurveTo(-14, -9 + mid, -30, -4 + tip); ctx.quadraticCurveTo(-24, mid, -22, 6 + mid); ctx.quadraticCurveTo(-16, 2 + mid, -11, 7 + mid * 0.5); ctx.quadraticCurveTo(-6, 4, 0, 10 + flap * 2);
  ctx.quadraticCurveTo(6, 4, 11, 7 + mid * 0.5); ctx.quadraticCurveTo(16, 2 + mid, 22, 6 + mid); ctx.quadraticCurveTo(24, mid, 30, -4 + tip); ctx.quadraticCurveTo(14, -9 + mid, 4.4, -4 + flap * 2); ctx.lineTo(2.4, -9 + flap * 2); ctx.closePath();
  ctx.save(); ctx.scale(s, s); ctx.fill(); ctx.restore();
}

/** Bats in the moonlight, mist over the hill and, now and then, a pair of eyes in the dark. */
const bats: SkyScene = (canvas, reduced) => {
  const flock = Array.from({ length: 10 }, (_, i) => ({ x: Math.random(), y: 0.06 + (i % 5) * 0.13 + Math.random() * 0.06, s: between(0.42, 1), v: between(28, 62), dir: i % 3 ? 1 : -1, phase: Math.random() * 7 }));
  const mist = Array.from({ length: 6 }, (_, i) => ({ x: i / 6 + Math.random() * 0.1, w: between(220, 380), v: between(3, 8) * (i % 2 ? 1 : -1), h: between(16, 30), y: between(24, 74) }));
  const eyes = [0.2, 0.47, 0.93].map((x, i) => ({ x, y: 38 + i * 9, wait: 1 + i * 2.6, open: 0 }));
  let time = 0, still = "";
  return animate(canvas, (ctx, width, height, dt) => {
    if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
    time += dt;
    ctx.clearRect(0, 0, width, height);
    for (const bat of width < 640 ? flock.slice(0, 6) : flock) {
      if (!reduced) { bat.x += (bat.dir * bat.v * dt) / width; if (bat.x > 1.1) bat.x = -0.1; else if (bat.x < -0.1) bat.x = 1.1; }
      ctx.save();
      ctx.globalAlpha = Math.min(1, 1.3 * behindText(width, bat.x)); ctx.fillStyle = "#12071f";
      ctx.translate(bat.x * width, (bat.y + Math.sin(time * 0.7 + bat.phase) * 0.03) * height); ctx.rotate(Math.sin(time * 0.9 + bat.phase) * 0.16);
      drawBat(ctx, bat.s * (width < 640 ? 0.7 : 1), reduced ? 0.4 : Math.sin(time * (11 - bat.s * 4) + bat.phase));
      ctx.restore();
    }
    for (const cloud of mist) {
      if (!reduced) { cloud.x += (cloud.v * dt) / width; if (cloud.x > 1.3) cloud.x = -0.3; else if (cloud.x < -0.3) cloud.x = 1.3; }
      ctx.save(); ctx.translate(cloud.x * width, height - cloud.y); ctx.scale(cloud.w / 100, cloud.h / 100);
      const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, 100); haze.addColorStop(0, "rgba(214,196,244,.2)"); haze.addColorStop(1, "rgba(214,196,244,0)");
      ctx.fillStyle = haze; ctx.fillRect(-100, -100, 200, 200); ctx.restore();
    }
    if (reduced) return;
    for (const pair of eyes) {
      pair.wait -= dt; if (pair.wait <= 0) { pair.open = pair.open ? 0 : 1; pair.wait = pair.open ? between(1.6, 3) : between(3, 8); }
      if (!pair.open) continue;
      const lid = Math.sin(pair.wait * 9) > 0.96 ? 0.15 : 1; ctx.fillStyle = "#ffd34a";
      for (const side of [-4, 4]) { ctx.beginPath(); ctx.ellipse(pair.x * width + side, height - pair.y, 2.1, 2.5 * lid, 0, 0, 7); ctx.fill(); }
    }
  });
};
export default bats;
