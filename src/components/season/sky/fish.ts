import { animate } from "../sparks";
import { behindText, type SkyScene } from "./kit";

/** A school of paper fish. All swim to the right except one, because it is the first of April. */
const fish: SkyScene = (canvas, reduced) => {
  const pictures = [1, 2, 3, 4].map((n) => { const image = new Image(); image.src = `/season/april-fish-${n}.svg`; return image; });
  const school = Array.from({ length: 17 }, (_, i) => { const depth = Math.random(); return { x: (i + Math.random()) / 17, y: 0.05 + ((i * 7) % 17) / 21 + Math.random() * 0.05, size: 20 + depth * 30, v: 9 + depth * 20, phase: Math.random() * 7, picture: pictures[i % 4], back: i === 6 }; }).sort((a, b) => a.size - b.size);
  let time = 0, still = 0;
  return animate(canvas, (ctx, width, height, dt) => {
    // Without motion the pictures only have to arrive once.
    if (reduced && still > 60) return;
    still++; time += dt;
    ctx.clearRect(0, 0, width, height);
    for (const one of width < 640 ? school.slice(4, 13) : school) {
      const dir = one.back ? -1 : 1;
      if (!reduced) { one.x += (dir * one.v * dt) / width; if (one.x > 1.08) one.x = -0.08; else if (one.x < -0.08) one.x = 1.08; }
      if (!one.picture.complete || !one.picture.naturalWidth) continue;
      const t = reduced ? one.phase : time;
      ctx.save();
      ctx.globalAlpha = (0.42 + one.size * 0.011) * behindText(width, one.x);
      ctx.translate(one.x * width, one.y * height + Math.sin(t * 0.8 + one.phase) * 5);
      ctx.rotate(Math.cos(t * 0.8 + one.phase) * 0.07 * dir);
      // The body bends a little with every stroke of the tail.
      ctx.scale(dir * (1 + Math.sin(t * (3 + one.v * 0.12) + one.phase) * 0.05), 1);
      ctx.drawImage(one.picture, -one.size, -one.size * 0.61, one.size * 2, one.size * 1.21);
      ctx.restore();
    }
  });
};
export default fish;
