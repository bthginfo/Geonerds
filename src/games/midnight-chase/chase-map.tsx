"use client";

import { useEffect, useRef, useState } from "react";
import { animate, FIREWORK_COLORS, Sparks } from "@/components/season/sparks";
import { wrapLng } from "@/components/globe/math";
import { buildWorld, type World } from "@/games/sleigh-drop/world";
import type { ZoneCity } from "./zones";

const NORTH = 78, SOUTH = -56, CENTER = 20;
export const MAP_RATIO = 360 / (NORTH - SOUTH) * 0.82;

/** Flat night map: the options carry the numbers of their buttons; fireworks rise where midnight strikes. */
export function ChaseMap({ options, answer, picked, at, guide, reduced, label, onPick, nameOf }: {
  options: ZoneCity[]; answer: ZoneCity; picked: ZoneCity | null; at: number; guide: boolean; reduced: boolean; label: string; onPick: (city: ZoneCity) => void; nameOf: (city: ZoneCity) => string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const live = useRef({ options, answer, picked, at, guide, nameOf });
  useEffect(() => { live.current = { options, answer, picked, at, guide, nameOf }; });
  const sparks = useRef(new Sparks());

  useEffect(() => {
    let alive = true;
    // Without the outlines the game still works: pins, names and answers do not depend on them.
    fetch("/geo/countries-110m.json").then((r) => (r.ok ? r.json() : null)).then((topo) => { if (alive && topo) setWorld(buildWorld(topo)); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!canvas.current) return;
    const fire = sparks.current;
    let land: Path2D | null = null, size = "", time = 0, shown = "", next = 0, sunAt = live.current.at;
    return animate(canvas.current, (ctx, width, height, dt) => {
      const now = live.current, x = (lng: number) => ((wrapLng(lng - CENTER) + 180) / 360) * width, y = (lat: number) => ((NORTH - lat) / (NORTH - SOUTH)) * height;
      time += dt;
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#0a1030"); sky.addColorStop(1, "#141b4a");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
      if (world && size !== `${width}x${height}`) {
        size = `${width}x${height}`;
        land = new Path2D();
        for (const ring of world.rings) for (const shift of [-360, 0, 360]) {
          if (ring.east + shift < CENTER - 180 || ring.west + shift > CENTER + 180) continue;
          for (let i = 0; i < ring.lng.length; i++) {
            const px = ((ring.lng[i] + shift - CENTER + 180) / 360) * width, py = y(ring.lat[i]);
            if (i) land.lineTo(px, py); else land.moveTo(px, py);
          }
          land.closePath();
        }
      }
      if (land) { ctx.fillStyle = "#2f3b7d"; ctx.fill(land); ctx.strokeStyle = "#4d5ba8"; ctx.lineWidth = 0.6; ctx.stroke(land); }

      // The sun stands over this longitude; midnight is on the other side of the Earth.
      sunAt = reduced ? now.at : sunAt + (now.at - sunAt) * Math.min(1, dt * 2.5);
      if (now.guide || now.picked) {
        const midnight = 180 - ((sunAt / 3_600_000) % 24) * 15 + 180;
        const mx = x(midnight), band = (width / 360) * 15;
        for (const shift of [-width, 0, width]) {
          const glow = ctx.createLinearGradient(mx + shift - band / 2, 0, mx + shift + band / 2, 0);
          glow.addColorStop(0, "rgba(255,211,92,0)"); glow.addColorStop(0.5, "rgba(255,211,92,.42)"); glow.addColorStop(1, "rgba(255,211,92,0)");
          ctx.fillStyle = glow; ctx.fillRect(mx + shift - band / 2, 0, band, height);
        }
      }

      const key = `${now.answer.en}:${now.at}:${now.picked ? 1 : 0}`;
      if (key !== shown) { shown = key; next = time + 0.1; if (!now.picked) fire.clear(); }
      if (now.picked && !reduced && time > next && !document.querySelector('[role="dialog"]')) {
        next = time + 0.55 + Math.random() * 0.5;
        const base = y(now.answer.lat);
        fire.launch(x(now.answer.lng) + (Math.random() - 0.5) * 50, base, Math.max(16, base - 30 - Math.random() * 50), FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)], Math.min(1, width / 700) * 0.75, 0.6);
      }
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const r = width < 520 ? 10 : 13;
      const pins = now.options.map((city) => ({ city, cx: Math.min(width - r - 3, Math.max(r + 3, x(city.lng))), cy: y(city.lat) }));
      // Singapore and Jakarta would sit on top of each other.
      pins.forEach((pin, i) => pins.slice(i + 1).forEach((other) => {
        const dx = other.cx - pin.cx, dy = other.cy - pin.cy, d = Math.hypot(dx, dy) || 1, push = Math.max(0, 2 * r + 2 - d) / 2 / d;
        pin.cx -= dx * push; pin.cy -= dy * push; other.cx += dx * push; other.cy += dy * push;
      }));
      pins.forEach(({ city, cx, cy }, index) => {
        const right = Boolean(now.picked) && city === now.answer, wrong = now.picked === city && !right;
        ctx.fillStyle = right ? "#10b981" : wrong ? "#e11d48" : "#ffffff";
        if (right || !now.picked) { ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(cx, cy, r + 4 + (reduced ? 1 : Math.sin(time * 3 + index) * 2), 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
        ctx.fillStyle = right || wrong ? "#fff" : "#141b4a"; ctx.font = `800 ${r + 2}px system-ui, sans-serif`;
        ctx.fillText(String(index + 1), cx, cy + 0.5);
      });
      if (width >= 520) {
        // Each name goes below its pin, or to the first side that is free.
        ctx.font = "600 13px system-ui, sans-serif"; ctx.lineWidth = 3.5; ctx.strokeStyle = "#0a1030"; ctx.fillStyle = "#fff";
        const taken = pins.map(({ cx, cy }) => ({ x: cx, y: cy, w: r + 2, h: r + 2 }));
        for (const { city, cx, cy } of pins) {
          const text = now.nameOf(city), w = ctx.measureText(text).width / 2 + 4;
          const spots = [[0, r + 11], [0, -r - 11], [r + w + 3, 0], [-r - w - 3, 0]].map(([dx, dy]) => ({ x: Math.min(width - w, Math.max(w, cx + dx)), y: cy + dy, w, h: 8 }));
          const spot = spots.find((free) => taken.every((box) => Math.abs(box.x - free.x) >= box.w + free.w || Math.abs(box.y - free.y) >= box.h + free.h)) ?? spots[0];
          taken.push(spot);
          ctx.strokeText(text, spot.x, spot.y); ctx.fillText(text, spot.x, spot.y);
        }
      }
      fire.draw(ctx, dt);
    });
  }, [world, reduced]);

  return <canvas ref={canvas} role="img" aria-label={label} style={{ aspectRatio: MAP_RATIO }} className="block w-full cursor-pointer rounded-2xl"
    onClick={(event) => {
      if (picked) return;
      const box = event.currentTarget.getBoundingClientRect(), px = event.clientX - box.left, py = event.clientY - box.top;
      const [best] = options.map((city) => ({ city, d: Math.hypot(((wrapLng(city.lng - CENTER) + 180) / 360) * box.width - px, ((NORTH - city.lat) / (NORTH - SOUTH)) * box.height - py) })).sort((a, b) => a.d - b.d);
      if (best.d < 26) onPick(best.city);
    }} />;
}
