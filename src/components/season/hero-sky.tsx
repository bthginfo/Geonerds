"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { useSeason } from "@/hooks/use-season";
import type { Season } from "@/lib/season";
import { useSettings } from "@/store/settings";
import { animate, FIREWORK_COLORS, Sparks } from "./sparks";

/** Snow, fireworks or petals behind the text of the home hero. Nothing moves for people who prefer that. */
export function HeroSky() {
  const season = useSeason();
  const festive = useSettings((state) => state.festive);
  const reduced = useReducedMotion();
  return season && festive ? <Sky key={season} season={season} reduced={reduced ?? false} /> : null;
}

/** Falling things are fainter behind the text, so that it stays easy to read. */
const behindText = (width: number, x: number) => (width < 640 ? 0.5 : x < 0.42 ? 0.3 : 1);

function fireworks(canvas: HTMLCanvasElement) {
  const sparks = new Sparks();
  let wait = 0.3;
  return animate(canvas, (ctx, width, height, dt) => {
    ctx.clearRect(0, 0, width, height);
    wait -= dt;
    if (wait <= 0) {
      wait = 1.1 + Math.random() * 1.4;
      // To the right of the text, where there is room.
      const x = width * (width < 640 ? 0.3 + Math.random() * 0.65 : 0.62 + Math.random() * 0.34);
      sparks.launch(x, height, height * (0.12 + Math.random() * 0.35), FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)], width < 640 ? 0.6 : 0.95);
    }
    sparks.draw(ctx, dt);
  });
}

/** Things that drift down and start again at the top; `draw` paints one of them around the origin. */
function drift<T extends { x: number; y: number; v: number }>(canvas: HTMLCanvasElement, things: readonly T[], onPhone: number, reduced: boolean, draw: (ctx: CanvasRenderingContext2D, thing: T, time: number) => void) {
  let time = 0, still = "";
  return animate(canvas, (ctx, width, height, dt) => {
    if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
    time += dt;
    ctx.clearRect(0, 0, width, height);
    for (const thing of things.slice(0, width < 640 ? onPhone : things.length)) {
      if (!reduced) { thing.y += (thing.v * dt) / height; if (thing.y > 1.02) { thing.y = -0.02; thing.x = Math.random(); } }
      ctx.save();
      ctx.globalAlpha = behindText(width, thing.x);
      ctx.translate(thing.x * width, thing.y * height);
      draw(ctx, thing, reduced ? 0 : time);
      ctx.restore();
    }
  });
}

const snow = (canvas: HTMLCanvasElement, reduced: boolean) => drift(
  canvas, Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 2.1, v: 14 + Math.random() * 26, phase: Math.random() * 7 })), 40, reduced,
  (ctx, flake, time) => {
    ctx.globalAlpha *= 0.35 + flake.r * 0.2;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(time ? Math.sin(time * 0.8 + flake.phase) * 9 : 0, 0, flake.r, 0, 7); ctx.fill();
  },
);

const PETALS = ["#ffc9da", "#ffe4ec", "#ffb0c8", "#fff6f9"];
const petals = (canvas: HTMLCanvasElement, reduced: boolean) => drift(
  canvas, Array.from({ length: 30 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 3 + Math.random() * 2.6, v: 11 + Math.random() * 15, phase: Math.random() * 7, color: PETALS[i % PETALS.length] })), 16, reduced,
  (ctx, petal, time) => {
    const swing = Math.sin(time * 0.7 + petal.phase), { r } = petal;
    ctx.globalAlpha *= 0.85;
    ctx.translate(swing * 22, 0);
    ctx.rotate(petal.phase + swing * 0.9);
    // Turning over while it falls.
    ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(time * 0.9 + petal.phase * 2)), 1);
    ctx.fillStyle = petal.color;
    ctx.beginPath(); ctx.moveTo(0, r); ctx.bezierCurveTo(-r * 1.25, r * 0.2, -r * 0.8, -r * 1.1, 0, -r * 0.75); ctx.bezierCurveTo(r * 0.8, -r * 1.1, r * 1.25, r * 0.2, 0, r); ctx.fill();
  },
);

function Sky({ season, reduced }: { season: Season; reduced: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    if (season === "newyear") return reduced ? undefined : fireworks(canvas.current);
    return season === "easter" ? petals(canvas.current, reduced) : snow(canvas.current, reduced);
  }, [season, reduced]);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
