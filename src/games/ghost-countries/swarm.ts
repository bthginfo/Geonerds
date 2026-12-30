import type { Spot } from "@/games/jigsaw/region";

/** Bats that scatter from behind the big ghost when it appears at the end. */

const SECONDS = 2.1, BATS = 9;

/** Wings go up and down, the body moves against them. */
function drawBat(ctx: CanvasRenderingContext2D, flap: number) {
  const tip = -flap * 11, mid = -flap * 5, body = flap * 2;
  ctx.beginPath();
  ctx.moveTo(0, -4 + body); ctx.lineTo(-2.4, -9 + body); ctx.lineTo(-4.4, -4 + body);
  ctx.quadraticCurveTo(-14, -9 + mid, -30, -4 + tip); ctx.quadraticCurveTo(-24, mid, -22, 6 + mid);
  ctx.quadraticCurveTo(-16, 2 + mid, -11, 7 + mid * 0.5); ctx.quadraticCurveTo(-6, 4, 0, 10 + body);
  ctx.quadraticCurveTo(6, 4, 11, 7 + mid * 0.5); ctx.quadraticCurveTo(16, 2 + mid, 22, 6 + mid);
  ctx.quadraticCurveTo(24, mid, 30, -4 + tip); ctx.quadraticCurveTo(14, -9 + mid, 4.4, -4 + body); ctx.lineTo(2.4, -9 + body);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
}

export class Swarm {
  private time = 0;

  get gone() { return this.time > SECONDS; }

  /** `from` is where the ghost waits. */
  draw(ctx: CanvasRenderingContext2D, dt: number, [x, y]: Spot) {
    this.time += dt;
    ctx.save();
    ctx.fillStyle = "#0d0620"; ctx.strokeStyle = "rgba(154,132,232,.55)"; ctx.lineJoin = "round";
    for (let i = 0; i < BATS; i++) {
      const t = (this.time - (i % 4) * 0.07) / (SECONDS - 0.3);
      if (t <= 0 || t >= 1) continue;
      // Mostly upwards and to both sides, like a fan.
      const angle = -Math.PI / 2 + ((i - (BATS - 1) / 2) / BATS) * 3.9, far = (1 - (1 - t) ** 1.7) * (250 + (i % 3) * 70), size = 0.34 + (i % 3) * 0.13 + t * 0.3;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 3.5);
      ctx.translate(x + Math.cos(angle) * far, y + Math.sin(angle) * far * 0.62 + Math.sin(this.time * 5 + i * 2) * 7);
      ctx.rotate(Math.cos(angle) * 0.35);
      ctx.scale(size, size);
      ctx.lineWidth = 1.2 / size;
      drawBat(ctx, Math.sin(this.time * (15 + (i % 3) * 2) + i));
      ctx.restore();
    }
    ctx.restore();
  }
}
