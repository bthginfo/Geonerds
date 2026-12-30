import { animate, FIREWORK_COLORS, Sparks } from "../sparks";
import { between, type SkyScene } from "./kit";

const fireworks: SkyScene = (canvas, reduced) => {
  if (reduced) return undefined;
  const sparks = new Sparks();
  let wait = 0.3;
  return animate(canvas, (ctx, width, height, dt) => {
    ctx.clearRect(0, 0, width, height);
    wait -= dt;
    if (wait <= 0) {
      wait = between(1.1, 2.5);
      // To the right of the text, where there is room.
      const x = width * (width < 640 ? between(0.3, 0.95) : between(0.62, 0.96));
      sparks.launch(x, height, height * between(0.12, 0.47), FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)], width < 640 ? 0.6 : 0.95);
    }
    sparks.draw(ctx, dt);
  });
};
export default fireworks;
