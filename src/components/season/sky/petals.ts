import { between, drift, motes, type SkyScene } from "./kit";

const COLORS = ["#ffc9da", "#ffe4ec", "#ffb0c8", "#fff6f9"];
const petals: SkyScene = (canvas, reduced) => drift(canvas, motes(30, 11, 26, (i) => ({ r: between(3, 5.6), color: COLORS[i % COLORS.length] })), 16, reduced, (ctx, petal, time) => {
  const swing = Math.sin(time * 0.7 + petal.phase), { r } = petal;
  ctx.globalAlpha *= 0.85;
  ctx.translate(swing * 22, 0);
  ctx.rotate(petal.phase + swing * 0.9);
  // Turning over while it falls.
  ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(time * 0.9 + petal.phase * 2)), 1);
  ctx.fillStyle = petal.color;
  ctx.beginPath(); ctx.moveTo(0, r); ctx.bezierCurveTo(-r * 1.25, r * 0.2, -r * 0.8, -r * 1.1, 0, -r * 0.75); ctx.bezierCurveTo(r * 0.8, -r * 1.1, r * 1.25, r * 0.2, 0, r); ctx.fill();
});
export default petals;
