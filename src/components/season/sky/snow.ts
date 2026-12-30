import { between, drift, motes, type SkyScene } from "./kit";

const snow: SkyScene = (canvas, reduced) => drift(canvas, motes(70, 14, 40, () => ({ r: between(0.7, 2.8) })), 40, reduced, (ctx, flake, time) => {
  ctx.globalAlpha *= 0.35 + flake.r * 0.2;
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(time ? Math.sin(time * 0.8 + flake.phase) * 9 : 0, 0, flake.r, 0, 7); ctx.fill();
});
export default snow;
