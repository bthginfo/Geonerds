"use client";

import { useEffect, useRef } from "react";
import { geoOrthographic, geoPath, type GeoProjection } from "d3-geo";
import { loadCountries } from "@/lib/geo";
import type { Place } from "./places";
import { DECLINATION, FULL_DAY, type SolsticeDay } from "./sun";

/** Fetches the small world file early, so that the first question already has its globe. */
export const preloadGlobe = () => { void loadCountries("110m").catch(() => undefined); };

const DAY = { sea: "#8fd2f7", land: "#fff4cf", edge: "rgba(74,120,170,.45)" }, NIGHT = { sea: "#26346f", land: "#4a5aa3", edge: "rgba(20,28,74,.5)" };

/**
 * A paper globe with the place in the middle. With `light` it is seen from the
 * side: the sun shines from the left, the axis leans as it does on this day,
 * and the circle the place travels in 24 hours lies partly in the light.
 */
export function HintGlobe({ place, minutes, day, light, size, label }: { place: Place; minutes: number; day: SolsticeDay; light: boolean; size: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { lat, lng } = place;
  useEffect(() => {
    let live = true;
    void loadCountries("110m").then((world) => {
      const canvas = ref.current, ctx = canvas?.getContext("2d");
      if (!live || !canvas || !ctx) return;
      const ratio = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = canvas.height = Math.round(size * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const projection = geoOrthographic().translate([size / 2, size / 2]).scale(size / 2 - 2).clipAngle(90).precision(0.4);
      if (light) projection.rotate([-lng, 0, DECLINATION[day]]);
      else projection.rotate([-lng, -Math.max(-60, Math.min(60, lat * 0.6))]);
      paint(ctx, projection, world as unknown as GeoJSON.Feature[], { lat, lng, minutes, light, size });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [lat, lng, minutes, day, light, size]);
  return <canvas ref={ref} role="img" aria-label={label} className="shrink-0" style={{ width: size, height: size }} />;
}

function paint(ctx: CanvasRenderingContext2D, projection: GeoProjection, world: GeoJSON.Feature[], { lat, lng, minutes, light, size }: { lat: number; lng: number; minutes: number; light: boolean; size: number }) {
  const path = geoPath(projection, ctx), middle = size / 2, R = middle - 2;
  const globe = (tone: typeof DAY) => {
    ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = tone.sea; ctx.fill();
    ctx.beginPath(); path({ type: "FeatureCollection", features: world }); ctx.fillStyle = tone.land; ctx.fill();
    ctx.strokeStyle = tone.edge; ctx.lineWidth = 0.5; ctx.stroke();
  };
  const circle = (latitude: number, from: number, to: number) => {
    const points: [number, number][] = [];
    for (let step = 0; step <= 60; step++) points.push([lng + from + ((to - from) * step) / 60, latitude]);
    ctx.beginPath();
    path({ type: "LineString", coordinates: points });
  };
  const stroke = (color: string, width: number, dash: number[] = []) => { ctx.setLineDash(dash); ctx.lineCap = dash.length ? "butt" : "round"; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.setLineDash([]); };
  ctx.clearRect(0, 0, size, size);
  globe(DAY);
  if (light) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(middle, 0, middle, size);
    ctx.clip();
    globe(NIGHT);
    ctx.restore();
    // The axis, sticking out a little.
    const [px, py] = projection([lng, 89.9]) ?? [middle, 2], lean = Math.hypot(px - middle, py - middle) || 1;
    ctx.beginPath();
    for (const way of [1, -1]) { ctx.moveTo(middle + ((px - middle) / lean) * (R - 1) * way, middle + ((py - middle) / lean) * (R - 1) * way); ctx.lineTo(middle + ((px - middle) / lean) * (R + 2) * way, middle + ((py - middle) / lean) * (R + 2) * way); }
    stroke("#2b3a78", 2);
    const lit = (minutes / FULL_DAY) * 180, wide = Math.max(2.4, size * 0.032);
    if (Math.abs(lat) < 89) {
      circle(lat, -89.5, 89.5); stroke("rgba(255,255,255,.9)", wide + 1.8);
      if (lit < 179) { circle(lat, lit - 90, 89.5); stroke("#7f8fe6", wide); }
      if (lit > 1) { circle(lat, -89.5, Math.min(89.5, lit - 90)); stroke("#ffb400", wide); }
    }
  } else { circle(0, -89.5, 89.5); stroke("rgba(43,58,120,.55)", 1, [3, 3]); }
  // The planet as a ball of paper: light from the upper left.
  const shade = ctx.createRadialGradient(size * 0.34, size * 0.28, size * 0.08, middle, middle, middle);
  shade.addColorStop(0, "rgba(255,255,255,.3)");
  shade.addColorStop(0.5, "rgba(255,255,255,0)");
  shade.addColorStop(1, "rgba(24,34,90,.26)");
  ctx.beginPath(); path({ type: "Sphere" }); ctx.fillStyle = shade; ctx.fill();
  const spot = Math.abs(lat) > 89 ? projection([lng, Math.sign(lat) * 89]) : projection([lng, lat]);
  if (!spot) return;
  const dot = Math.max(3.6, size * 0.048);
  ctx.beginPath(); ctx.arc(spot[0], spot[1], dot + 1.8, 0, 7); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.beginPath(); ctx.arc(spot[0], spot[1], dot, 0, 7); ctx.fillStyle = "#c2278f"; ctx.fill();
}
