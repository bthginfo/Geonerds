import { animate } from "../sparks";
import { behindText, between, motes, type SkyScene } from "./kit";

/** Windows of /season/advent-village.svg (960 by 124), in the order in which they light up from the first to the 24th of December. */
const VILLAGE = 960;
const WINDOWS = [[602, 37], [880, 59], [151, 55], [429, 81], [715, 76], [40, 69], [350, 51], [683, 51], [916, 59], [151, 80], [588, 63], [782, 71], [72, 69], [350, 76], [715, 51], [504, 50], [233, 73], [616, 63], [810, 71], [56, 41], [350, 25], [683, 76], [504, 80], [267, 73]];

/** Snow over the village, where one more window is lit on every day of Advent. */
const village: SkyScene = (canvas, reduced) => {
  const flakes = motes(64, 13, 36, () => ({ r: between(0.7, 2.7) }));
  const today = new Date(), lit = WINDOWS.slice(0, today.getMonth() === 11 ? Math.min(24, today.getDate()) : 24);
  let time = 0, still = "";
  return animate(canvas, (ctx, width, height, dt) => {
    if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
    time += dt;
    ctx.clearRect(0, 0, width, height);
    const s = width / VILLAGE;
    ctx.save(); ctx.translate(0, height - 124 * s); ctx.scale(s, s);
    lit.forEach(([x, y], i) => {
      const warm = reduced ? 1 : 0.92 + 0.08 * Math.sin(time * 2 + i * 1.7), glow = ctx.createRadialGradient(x, y + 7, 2, x, y + 7, 26);
      glow.addColorStop(0, `rgba(255,205,110,${0.5 * warm})`); glow.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = glow; ctx.fillRect(x - 26, y - 19, 52, 52);
      ctx.fillStyle = "#ffd878"; ctx.fillRect(x - 6, y, 12, 15);
      ctx.fillStyle = "#7a4a2a"; ctx.fillRect(x - 0.7, y, 1.4, 15); ctx.fillRect(x - 6, y + 6.2, 12, 1.4);
      // The shutters stand open.
      ctx.fillStyle = "#8d3f52"; ctx.fillRect(x - 11, y - 0.5, 4.4, 16); ctx.fillRect(x + 6.6, y - 0.5, 4.4, 16);
    });
    ctx.restore();
    ctx.fillStyle = "#fff";
    for (const flake of flakes.slice(0, width < 640 ? 38 : flakes.length)) {
      if (!reduced) { flake.y += (flake.v * dt) / height; if (flake.y > 1.03) { flake.y = -0.03; flake.x = Math.random(); } }
      ctx.globalAlpha = (0.35 + flake.r * 0.2) * behindText(width, flake.x);
      ctx.beginPath(); ctx.arc(flake.x * width + (reduced ? 0 : Math.sin(time * 0.8 + flake.phase) * 9), flake.y * height, flake.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
};
export default village;
