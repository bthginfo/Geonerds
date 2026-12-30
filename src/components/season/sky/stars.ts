import { drift, motes, type SkyScene } from "./kit";

/** A clear night: stars that stand still and twinkle, fewer towards the horizon. */
const stars: SkyScene = (canvas, reduced) => drift(canvas, motes(90, 0, 0, () => ({ r: 0.5 + Math.random() ** 3 * 1.5 })).map((star) => ({ ...star, y: star.y ** 1.5 * 0.8 })), 55, reduced, (ctx, star, time) => {
  ctx.globalAlpha *= 0.95 * (0.55 + 0.45 * Math.sin(time * (0.6 + star.phase * 0.2) + star.phase * 5));
  ctx.fillStyle = star.r > 1.4 ? "#ffe9b8" : "#fff";
  ctx.beginPath();
  if (star.r > 1.3) { for (let i = 0; i < 8; i++) { const angle = (i * Math.PI) / 4, reach = i % 2 ? star.r * 0.5 : star.r * 2; ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach); } } else ctx.arc(0, 0, star.r, 0, 7);
  ctx.fill();
});
export default stars;
