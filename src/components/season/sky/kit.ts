import { animate } from "../sparks";

/** Plays on the canvas behind the text of the home hero until the returned function is called. */
export type SkyScene = (canvas: HTMLCanvasElement, reduced: boolean) => (() => void) | undefined;

/** Things that move are fainter behind the text, so that it stays easy to read. */
export const behindText = (width: number, x: number) => (width < 640 ? 0.5 : x < 0.5 ? 0.3 : 1);
export const between = (low: number, high: number) => low + Math.random() * (high - low);

export interface Mote { x: number; y: number; /** Pixels per second, downwards. */ v: number; phase: number }
/** `count` things at random places; `make` adds what makes them different. */
export const motes = <T extends object>(count: number, slow: number, fast: number, make: (index: number) => T): (Mote & T)[] =>
  Array.from({ length: count }, (_, index) => ({ x: Math.random(), y: Math.random(), v: between(slow, fast), phase: Math.random() * 7, ...make(index) }));

/**
 * Things that fall, or rise when their speed is negative, and start again at the other edge.
 * `draw` paints one of them around the origin. With reduced motion they stand still.
 */
export function drift<T extends Mote>(canvas: HTMLCanvasElement, things: readonly T[], onPhone: number, reduced: boolean, draw: (ctx: CanvasRenderingContext2D, thing: T, time: number) => void) {
  let time = 0, still = "";
  return animate(canvas, (ctx, width, height, dt) => {
    if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
    time += dt;
    ctx.clearRect(0, 0, width, height);
    for (const thing of things.slice(0, width < 640 ? onPhone : things.length)) {
      if (!reduced) {
        thing.y += (thing.v * dt) / height;
        if (thing.y > 1.06 || thing.y < -0.06) { thing.y = thing.v > 0 ? -0.05 : 1.05; thing.x = Math.random(); }
      }
      ctx.save();
      ctx.globalAlpha = behindText(width, thing.x);
      ctx.translate(thing.x * width, thing.y * height);
      draw(ctx, thing, reduced ? 0 : time);
      ctx.restore();
    }
  });
}
