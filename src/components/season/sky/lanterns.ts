import { between, drift, motes, type SkyScene } from "./kit";

/** Sky lanterns that rise slowly, the near ones larger and brighter. */
const lanterns: SkyScene = (canvas, reduced) => drift(canvas, motes(22, 0, 0, () => ({ r: 3.5 + Math.random() ** 2 * 6 })).map((light) => ({ ...light, v: -5 - light.r * between(1.1, 1.7) })), 12, reduced, (ctx, light, time) => {
  const { r, phase } = light, flicker = 0.86 + 0.14 * Math.sin(time * 5 + phase * 9);
  ctx.globalAlpha *= 0.4 + r * 0.055;
  ctx.translate(Math.sin(time * 0.35 + phase) * 14, 0);
  ctx.rotate(Math.sin(time * 0.5 + phase * 2) * 0.09);
  const glow = ctx.createRadialGradient(0, r * 0.4, 0, 0, r * 0.4, r * 3.4);
  glow.addColorStop(0, `rgba(255,196,92,${0.42 * flicker})`); glow.addColorStop(1, "rgba(255,170,60,0)");
  ctx.fillStyle = glow; ctx.fillRect(-r * 4, -r * 4, r * 8, r * 8);
  const paper = ctx.createLinearGradient(0, -r * 1.25, 0, r * 1.2);
  paper.addColorStop(0, "#d9552c"); paper.addColorStop(0.6, "#ff9a3d"); paper.addColorStop(1, "#ffe6a0");
  ctx.fillStyle = paper;
  ctx.beginPath(); ctx.moveTo(-r * 0.62, r * 1.15); ctx.bezierCurveTo(-r * 1.15, 0, -r * 1.1, -r * 1.3, 0, -r * 1.3); ctx.bezierCurveTo(r * 1.1, -r * 1.3, r * 1.15, 0, r * 0.62, r * 1.15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff4cf"; ctx.beginPath(); ctx.ellipse(0, r * 1.1, r * 0.5, r * 0.2 * flicker, 0, 0, 7); ctx.fill();
});
export default lanterns;
