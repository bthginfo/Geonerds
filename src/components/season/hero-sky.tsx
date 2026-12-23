"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { useSeason } from "@/hooks/use-season";
import type { Season } from "@/lib/season";
import { useSettings } from "@/store/settings";
import { animate, FIREWORK_COLORS, Sparks } from "./sparks";

/** Snow or fireworks behind the text of the home hero. Nothing moves for people who prefer that. */
export function HeroSky() {
  const season = useSeason();
  const festive = useSettings((state) => state.festive);
  const reduced = useReducedMotion();
  return season && festive ? <Sky key={season} season={season} reduced={reduced ?? false} /> : null;
}

function Sky({ season, reduced }: { season: Season; reduced: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    if (season === "newyear") {
      if (reduced) return;
      const sparks = new Sparks();
      let wait = 0.3;
      return animate(canvas.current, (ctx, width, height, dt) => {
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
    const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 2.1, v: 14 + Math.random() * 26, phase: Math.random() * 7 }));
    let time = 0, still = "";
    return animate(canvas.current, (ctx, width, height, dt) => {
      if (reduced) { if (still === `${width}x${height}`) return; still = `${width}x${height}`; }
      time += dt;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#fff";
      for (const flake of flakes.slice(0, width < 640 ? 40 : 70)) {
        if (!reduced) { flake.y += (flake.v * dt) / height; if (flake.y > 1.02) { flake.y = -0.02; flake.x = Math.random(); } }
        // Fainter behind the text, so that it stays easy to read.
        ctx.globalAlpha = (0.35 + flake.r * 0.2) * (width < 640 ? 0.5 : flake.x < 0.5 ? 0.3 : 1);
        ctx.beginPath(); ctx.arc(flake.x * width + (reduced ? 0 : Math.sin(time * 0.8 + flake.phase) * 9), flake.y * height, flake.r, 0, 7); ctx.fill();
      }
    });
  }, [season, reduced]);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
