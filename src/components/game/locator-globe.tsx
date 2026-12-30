"use client";

import { useEffect, useRef } from "react";
import { geoCentroid, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { loadCountries } from "@/lib/geo";
import { cn, tweenAt } from "@/lib/utils";

/** Where the last globe stopped: the next one turns on from there. */
let lastCenter: [number, number] = [12, 24];

/** Fetch the small world file early, so the first answer already has its globe. */
export const preloadLocator = () => { void loadCountries("110m").catch(() => undefined); };

const graticule = geoGraticule10();

/** A small globe that turns to a place after every answer: where on Earth is it? */
export function LocatorGlobe({ ccn3, at, size = 84, className }: {
  ccn3?: string | null;
  /** [lat, lng]; also marks countries too small to see. */
  at: [number, number] | null;
  size?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lat = at?.[0], lng = at?.[1];
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || lat === undefined || lng === undefined) return;
    let frame = 0, live = true;
    void loadCountries("110m").then((world) => {
      const context = canvas.getContext("2d");
      if (!live || !context) return;
      const ratio = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = canvas.height = Math.round(size * ratio);
      context.scale(ratio, ratio);
      const style = getComputedStyle(canvas), dark = document.documentElement.classList.contains("dark");
      const accent = style.getPropertyValue("--primary").trim() || "#2563eb";
      const target = ccn3 ? world.find((country) => String(country.id) === ccn3) : undefined;
      const others = world.filter((country) => country !== target) as unknown as GeoJSON.Feature[];
      const projection = geoOrthographic().translate([size / 2, size / 2]).scale(size / 2 - 1.5).clipAngle(90);
      const path = geoPath(projection, context);
      const fill = (color: string, fallback: string) => { context.fillStyle = fallback; context.fillStyle = color; };
      const draw = (center: [number, number]) => {
        projection.rotate([-center[0], -center[1] * 0.85]);
        context.clearRect(0, 0, size, size);
        context.beginPath(); path({ type: "Sphere" }); fill(dark ? "oklch(0.32 0.045 250)" : "oklch(0.88 0.05 232)", dark ? "#22304a" : "#c9dff0"); context.fill();
        context.beginPath(); path(graticule); context.strokeStyle = dark ? "rgba(255,255,255,.09)" : "rgba(255,255,255,.55)"; context.lineWidth = 0.6; context.stroke();
        context.beginPath(); path({ type: "FeatureCollection", features: others }); fill(dark ? "oklch(0.52 0.02 250)" : "oklch(0.995 0.004 110)", dark ? "#5c6779" : "#fdfefb"); context.fill();
        context.strokeStyle = dark ? "rgba(20,28,44,.7)" : "rgba(90,115,150,.45)"; context.lineWidth = 0.5; context.stroke();
        if (target) { context.beginPath(); path(target as unknown as GeoJSON.Feature); fill(accent, "#2563eb"); context.fill(); }
        const spot = projection([lng, lat]);
        const bounds = target ? path.bounds(target as unknown as GeoJSON.Feature) : null;
        const small = !bounds || Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) < 9;
        if (spot && small) {
          context.beginPath(); context.arc(spot[0], spot[1], 3.2, 0, 7); fill(accent, "#2563eb"); context.fill();
          context.lineWidth = 1.4; context.strokeStyle = "#fff"; context.stroke();
          context.beginPath(); context.arc(spot[0], spot[1], 7.5, 0, 7); context.strokeStyle = accent; context.stroke();
        }
        const shade = context.createRadialGradient(size * 0.34, size * 0.28, size * 0.1, size / 2, size / 2, size / 2);
        shade.addColorStop(0, "rgba(255,255,255,.28)"); shade.addColorStop(0.5, "rgba(255,255,255,0)"); shade.addColorStop(1, dark ? "rgba(0,0,0,.5)" : "rgba(30,50,90,.28)");
        context.beginPath(); path({ type: "Sphere" }); context.fillStyle = shade; context.fill();
      };
      // The reference point can lie in the sea or far from the mainland; the shape itself is the better centre.
      const goal = target ? geoCentroid(target as unknown as GeoJSON.Feature) : [lng, lat] as [number, number];
      const way = geoInterpolate(lastCenter, goal);
      lastCenter = goal;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { draw(goal); return; }
      const start = performance.now();
      const step = (now: number) => {
        const p = tweenAt(now, start, 850);
        draw(way(1 - (1 - p) ** 3));
        if (p < 1) frame = requestAnimationFrame(step);
      };
      step(start);
    }).catch(() => undefined);
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [ccn3, lat, lng, size]);
  return <canvas ref={ref} aria-hidden="true" className={cn("shrink-0 rounded-full", className)} style={{ width: size, height: size }} />;
}
