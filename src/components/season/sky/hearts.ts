import { between, drift, motes, type SkyScene } from "./kit";

const COLORS = ["#ff9dbd", "#ffd0de", "#ff6f98", "#ffffff"];
/** Paper hearts that rise and turn in the draught. */
const hearts: SkyScene = (canvas, reduced) => drift(canvas, motes(26, 0, 0, (i) => ({ r: between(3, 8), color: COLORS[i % COLORS.length] })).map((heart) => ({ ...heart, v: -7 - heart.r * 2 })), 14, reduced, (ctx, { r, phase, color }, time) => {
  const swing = Math.sin(time * 0.6 + phase);
  ctx.globalAlpha *= 0.3 + r * 0.05;
  ctx.translate(swing * 16, 0);
  ctx.rotate(swing * 0.35);
  ctx.scale(0.45 + 0.55 * Math.abs(Math.cos(time * 0.55 + phase * 2)), 1);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, r); ctx.bezierCurveTo(-r * 0.6, r * 0.5, -r * 1.05, r * 0.1, -r, -r * 0.35); ctx.bezierCurveTo(-r, -r * 0.9, -r * 0.3, -r, 0, -r * 0.45); ctx.bezierCurveTo(r * 0.3, -r, r, -r * 0.9, r, -r * 0.35); ctx.bezierCurveTo(r * 1.05, r * 0.1, r * 0.6, r * 0.5, 0, r); ctx.fill();
});
export default hearts;
