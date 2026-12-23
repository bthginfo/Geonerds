"use client";

import { useEffect, useRef, useState } from "react";
import { animate, FIREWORK_COLORS, Sparks } from "@/components/season/sparks";
import { createSeededRandom } from "@/lib/random";

interface Dot { u: number; v: number; color: string; fromX: number; fromY: number; drift: number; delay: number }
const RISE = 0.9, SPREAD = 0.7, FADE = 1.5;

/** Very dark flag colours would vanish in the night sky, so they glow in slate instead. */
function glow(r: number, g: number, b: number) {
  const light = 0.3 * r + 0.59 * g + 0.11 * b, lift = light < 42 ? 0.45 : light < 70 ? 0.2 : 0;
  const mix = (value: number, to: number) => Math.round(value * (1 - lift) + to * lift);
  return `rgb(${mix(r, 128)},${mix(g, 134)},${mix(b, 170)})`;
}

const skyline = (() => {
  const random = createSeededRandom("flag-fireworks:skyline"), houses: { x: number; w: number; h: number; lights: [number, number][] }[] = [];
  for (let x = 0; x < 1;) { const w = 0.025 + random() * 0.05, h = 0.25 + random() * 0.75; houses.push({ x, w, h, lights: Array.from({ length: 5 }, () => [0.15 + random() * 0.7, 0.12 + random() * 0.7]) }); x += w; }
  return houses;
})();

/** One rocket: it rises, bursts into a flag made of sparks, and fades. */
export function FireworkSky({ flag, ratio, columns, hold, revealed, stay, reduced, label, onBurst, onFaded }: {
  flag: string; ratio: number; columns: number; hold: number; revealed: boolean; /** Practice: the flag does not fade. */ stay: boolean; reduced: boolean; label: string; onBurst: () => void; onFaded: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ revealed, onBurst, onFaded });
  useEffect(() => { live.current = { revealed, onBurst, onFaded }; });
  const [dots, setDots] = useState<{ flag: string; list: Dot[]; image: HTMLCanvasElement } | null>(null);

  useEffect(() => {
    let alive = true;
    const image = new Image(), rows = Math.max(6, Math.round(columns / ratio));
    image.onload = () => {
      if (!alive) return;
      // Drawn large first: averaging keeps thin stripes that single samples would miss.
      const big = document.createElement("canvas"); big.width = columns * 8; big.height = rows * 8;
      big.getContext("2d")!.drawImage(image, 0, 0, big.width, big.height);
      const small = document.createElement("canvas"); small.width = columns; small.height = rows;
      const ctx = small.getContext("2d", { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = "high"; ctx.drawImage(big, 0, 0, columns, rows);
      const { data } = ctx.getImageData(0, 0, columns, rows), random = createSeededRandom(`sky:${flag}`), list: Dot[] = [];
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        const k = (y * columns + x) * 4;
        if (data[k + 3] < 110) continue;
        const angle = random() * 6.28, far = Math.sqrt(random()) * 0.28;
        list.push({ u: (x + 0.5) / columns, v: (y + 0.5) / rows, color: glow(data[k], data[k + 1], data[k + 2]), fromX: Math.cos(angle) * far, fromY: Math.sin(angle) * far, drift: random(), delay: random() * 0.35 });
      }
      setDots({ flag, list, image: small });
    };
    // A flag that cannot load must not block the round.
    image.onerror = () => { if (alive) { live.current.onBurst(); live.current.onFaded(); } };
    image.src = `/flags-true/${flag}.svg`;
    return () => { alive = false; };
  }, [flag, ratio, columns]);

  useEffect(() => {
    if (!canvas.current) return;
    const sparks = new Sparks(), ready = dots?.flag === flag ? dots : null;
    const rise = reduced ? 0 : RISE, spread = reduced ? 0.01 : SPREAD;
    let time = 0, burst = false, faded = false, extra = 0, back = 0;
    return animate(canvas.current, (ctx, width, height, dt) => {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#050817"); sky.addColorStop(0.7, "#101a45"); sky.addColorStop(1, "#2a2560");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#cdd8ff";
      for (let i = 0; i < 60; i++) { ctx.globalAlpha = 0.25 + ((i * 37) % 50) / 100; ctx.fillRect(((i * 0.618) % 1) * width, ((i * 0.377) % 0.75) * height, 1.2, 1.2); }
      ctx.globalAlpha = 1;
      const ground = height * 0.16;
      ctx.fillStyle = "#060a1c";
      for (const house of skyline) ctx.fillRect(house.x * width, height - ground * house.h, house.w * width + 1, ground);
      ctx.fillStyle = "#ffcf6b";
      for (const house of skyline) for (const [u, v] of house.lights) ctx.fillRect((house.x + house.w * u) * width, height - ground * house.h * v, 1.6, 1.6);

      if (!ready || document.querySelector('[role="dialog"]')) return;
      time += dt;
      const w = Math.min(width * 0.82, (height - ground - 34) * ratio, 520), h = w / ratio, cx = width / 2, cy = (height - ground) / 2 + 4;
      if (time < rise) {
        const t = time / rise, y = height - (height - cy) * (1 - (1 - t) ** 2);
        const trail = ctx.createLinearGradient(0, y, 0, y + 60);
        trail.addColorStop(0, "#fff1c4"); trail.addColorStop(1, "rgba(255,180,80,0)");
        ctx.strokeStyle = trail; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx, y + 60); ctx.stroke();
        return;
      }
      if (!burst) { burst = true; live.current.onBurst(); }
      const age = time - rise, end = spread + hold;
      if (age > end && !faded && !stay) { faded = true; live.current.onFaded(); }
      const fade = stay || age < end ? 0 : Math.min(1, (age - end) / FADE);
      // After the answer the flag comes back, so that everybody sees what it was.
      if (live.current.revealed) back = Math.min(1, back + dt * (reduced ? 100 : 2.5));
      const gone = fade * (1 - back), alpha = 1 - gone;
      if (alpha > 0.01) {
        const settle = Math.min(1, age / spread), size = (w / columns) * 0.42;
        ctx.save(); ctx.globalAlpha = 0.3 * settle * alpha; ctx.imageSmoothingEnabled = true;
        ctx.drawImage(ready.image, cx - w / 2 - size, cy - h / 2 - size, w + size * 2, h + size * 2); ctx.restore();
        for (const dot of ready.list) {
          const t = Math.min(1, Math.max(0, settle * 1.35 - dot.delay)), out = 1 - (1 - t) ** 3;
          const sx = cx + dot.fromX * w * (1 - out) + (dot.u - 0.5) * w * out, sy = cy + dot.fromY * w * (1 - out) + (dot.v - 0.5) * h * out;
          ctx.globalAlpha = alpha * (reduced ? 1 : 0.82 + 0.18 * Math.sin(time * 9 + dot.drift * 40));
          ctx.fillStyle = dot.color;
          ctx.beginPath(); ctx.arc(sx + gone * (dot.drift - 0.5) * 30, sy + gone * gone * (26 + dot.drift * 60), size * (1 - gone * 0.5), 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (live.current.revealed && !reduced && time > extra) {
        extra = time + 0.5 + Math.random() * 0.5;
        sparks.launch(width * (Math.random() < 0.5 ? 0.04 + Math.random() * 0.14 : 0.82 + Math.random() * 0.14), height - ground, height * (0.15 + Math.random() * 0.4), FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)], 0.7, 0.7);
      }
      sparks.draw(ctx, dt);
    });
  }, [dots, flag, ratio, columns, hold, stay, reduced]);

  return <canvas ref={canvas} role="img" aria-label={label} className="block h-[min(46dvh,420px)] w-full rounded-3xl" />;
}
