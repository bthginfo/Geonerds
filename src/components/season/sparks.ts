/** Small firework engine for a 2D canvas, shared by the New Year hero and the two New Year games. */
interface Spark { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
interface Shell { x: number; to: number; from: number; age: number; time: number; color: string; power: number }

export const FIREWORK_COLORS = ["#ffd35c", "#ff7a59", "#ff5fa2", "#8ad8ff", "#a6f0a4", "#c9a7ff"];

export class Sparks {
  private sparks: Spark[] = [];
  private shells: Shell[] = [];

  get busy() { return this.sparks.length + this.shells.length > 0; }
  clear() { this.sparks = []; this.shells = []; }

  /** A rocket from (x, from) that bursts at (x, to). */
  launch(x: number, from: number, to: number, color: string, power = 1, time = 0.9) { this.shells.push({ x, from, to, age: 0, time, color, power }); }

  burst(x: number, y: number, color: string, power = 1) {
    const count = Math.round(46 * Math.min(1.4, power));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.2, speed = (50 + Math.random() * 85) * power;
      this.sparks.push({ x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0, max: 0.9 + Math.random() * 0.8, color: i % 5 ? color : "#fff6d8", size: 1 + Math.random() * 1.1 });
    }
    if (this.sparks.length > 700) this.sparks.splice(0, this.sparks.length - 700);
  }

  draw(ctx: CanvasRenderingContext2D, dt: number) {
    this.shells = this.shells.filter((shell) => {
      shell.age += dt;
      const t = Math.min(1, shell.age / shell.time), y = shell.from + (shell.to - shell.from) * (1 - (1 - t) ** 2);
      if (t >= 1) { this.burst(shell.x, shell.to, shell.color, shell.power); return false; }
      const trail = ctx.createLinearGradient(0, y, 0, y + 34);
      trail.addColorStop(0, "#fff1c4"); trail.addColorStop(1, "rgba(255,190,90,0)");
      ctx.strokeStyle = trail; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(shell.x, y); ctx.lineTo(shell.x, y + 34); ctx.stroke();
      return true;
    });
    ctx.save();
    ctx.lineCap = "round";
    this.sparks = this.sparks.filter((s) => {
      s.life += dt;
      if (s.life >= s.max) return false;
      s.px = s.x; s.py = s.y;
      const drag = Math.max(0, 1 - 1.7 * dt);
      s.vx *= drag; s.vy = s.vy * drag + 42 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      ctx.globalAlpha = (1 - s.life / s.max) ** 0.7;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.size;
      ctx.beginPath(); ctx.moveTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); ctx.lineTo(s.x, s.y); ctx.stroke();
      return true;
    });
    ctx.restore();
  }
}

/** Sizes a canvas for its box and the screen; returns the box in CSS pixels with the context scaled to match. */
export function fitCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; width: number; height: number } {
  const ratio = Math.min(2, window.devicePixelRatio || 1), width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
  const w = Math.round(width * ratio), h = Math.round(height * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

/** Calls `draw` for every frame while the canvas can be seen. */
export function animate(canvas: HTMLCanvasElement, draw: (ctx: CanvasRenderingContext2D, width: number, height: number, dt: number) => void): () => void {
  let frame = 0, last = 0, visible = true;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const { ctx, width, height } = fitCanvas(canvas);
    draw(ctx, width, height, dt);
  };
  const update = () => { cancelAnimationFrame(frame); last = 0; if (visible && !document.hidden) frame = requestAnimationFrame(loop); };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", update);
  update();
  return () => { cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener("visibilitychange", update); };
}
