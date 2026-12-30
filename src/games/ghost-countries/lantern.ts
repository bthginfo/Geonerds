import type { Spot } from "@/games/jigsaw/region";
import type { Size, View } from "./camera";
import type { MapLayers } from "./layers";
import { lerp, step } from "./scene";

/** The one warm light: a round piece of the coloured map that follows the finger over the night. */

const SPRITE = 256;

function sprite(stops: readonly [number, string][]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE;
  const ctx = canvas.getContext("2d")!, half = SPRITE / 2, light = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [at, color] of stops) light.addColorStop(at, color);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, SPRITE, SPRITE);
  return canvas;
}

export class Lantern {
  at: Spot = [0, 0];
  goal: Spot = [0, 0];
  /** Pixels on the screen. */
  radius = 0;
  reach = 0;
  private time = 0;
  private readonly piece = document.createElement("canvas");
  private readonly mask = sprite([[0, "#000"], [0.34, "rgba(0,0,0,.94)"], [0.6, "rgba(0,0,0,.66)"], [0.8, "rgba(0,0,0,.26)"], [0.92, "rgba(0,0,0,.07)"], [1, "rgba(0,0,0,0)"]]);
  private readonly glow = sprite([[0, "rgba(255,200,124,.25)"], [0.3, "rgba(255,168,84,.15)"], [0.65, "rgba(255,132,50,.06)"], [1, "rgba(255,110,30,0)"]]);

  /** Moves towards its goal. Without motion it is there at once. */
  carry(dt: number, calm: boolean) {
    this.time += dt;
    const near = calm ? 1 : step(13, dt), wide = calm ? 1 : step(5, dt);
    this.at = [lerp(this.at[0], this.goal[0], near), lerp(this.at[1], this.goal[1], near)];
    this.radius = lerp(this.radius, this.reach, wide);
  }

  draw(ctx: CanvasRenderingContext2D, layers: MapLayers, view: View, screen: Size, ratio: number, calm: boolean) {
    const flicker = calm ? 1 : 1 + 0.012 * Math.sin(this.time * 7.3) + 0.01 * Math.sin(this.time * 12.7), r = this.radius * flicker;
    if (r < 8) return;
    const drift = calm ? 0 : 3, x = this.at[0] + Math.sin(this.time * 1.1) * drift, y = this.at[1] + Math.sin(this.time * 1.7) * drift;
    const wide = Math.ceil(r * 2 * ratio);
    // Grows in steps: a new size for every flicker would mean new memory for every frame.
    if (Math.min(this.piece.width, this.piece.height) < wide || this.piece.width > wide * 2.5) this.piece.width = this.piece.height = Math.ceil(wide / 64 + 1) * 64;
    const light = this.piece.getContext("2d")!;
    light.setTransform(1, 0, 0, 1, 0, 0);
    light.clearRect(0, 0, this.piece.width, this.piece.height);
    light.setTransform(ratio, 0, 0, ratio, (r - x) * ratio, (r - y) * ratio);
    layers.draw(light, "lit", view, screen);
    light.globalCompositeOperation = "destination-in";
    light.drawImage(this.mask, x - r, y - r, r * 2, r * 2);
    light.globalCompositeOperation = "source-over";
    ctx.drawImage(this.piece, 0, 0, wide, wide, x - r, y - r, wide / ratio, wide / ratio);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(this.glow, x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5);
    ctx.restore();
  }

  dispose() { this.piece.width = this.piece.height = 0; }
}
