"use client";

import { useEffect, useMemo, useRef } from "react";
import { geoGraticule, geoNaturalEarth1, geoPath } from "d3-geo";
import { getCountryByCca2, getCountryByCca3 } from "@/data/countries";
import { loadCountries } from "@/lib/geo";
import { cn } from "@/lib/utils";
import type { ReviewItem } from "./review";

export interface RunMark {
  good: boolean;
  /** Countries to colour, as ISO numeric codes. */
  countries: string[];
  /** [lat, lng] of the place itself, or of a country too small to see. */
  at: (readonly [number, number])[];
  /** [lat, lng] of a guess somewhere else: a line leads from it to the place. */
  from?: readonly [number, number];
}

/** Where the questions of a run lie: from the item itself, the country codes in its key, or its flag. */
export function marksOf(review: readonly ReviewItem[]): RunMark[] {
  return review.flatMap((item): RunMark[] => {
    if (item.at) return [{ good: item.good, countries: [], at: [item.at], from: item.from }];
    const named = [...new Set(item.key.match(/\b[A-Z]{3}\b/g) ?? [])].flatMap((code) => getCountryByCca3(code) ?? []);
    const countries = named.length ? named : item.flag ? [getCountryByCca2(item.flag)].flatMap((country) => country ?? []) : [];
    if (!countries.length) return [];
    return [{ good: item.good, countries: countries.map((country) => String(country.ccn3)), at: countries.flatMap((country) => (country.latlng ? [country.latlng as [number, number]] : [])) }];
  });
}

const STEP_MS = 90, GROW_MS = 420;
/** How close the map may go, as a multiple of the whole world. Places in one country need more than countries in their surroundings. */
const CLOSEST = { countries: 4, places: 16 };
const graticule = geoGraticule().extentMinor([[-180, -90 + 1e-6], [180, 90 - 1e-6]])();

/** The run on a world map: right answers green, wrong ones red, in the order they were given. */
export function RunMap({ marks, path = [], className }: {
  marks: readonly RunMark[];
  /** The way travelled, as [lat, lng] stops. */
  path?: readonly [number, number][];
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = useMemo(() => JSON.stringify([marks, path]), [marks, path]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const [runMarks, stops] = JSON.parse(key) as [RunMark[], [number, number][]];
    let frame = 0, live = true, width = 0, started = 0;
    let redraw: ((now: number) => boolean) | null = null;
    let stop: () => void = () => undefined;
    const loop = (now: number) => {
      frame = 0;
      started ||= now;
      if (redraw?.(now - started)) frame = requestAnimationFrame(loop);
    };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void loadCountries("110m").then((world) => {
      if (!live) return;
      const shapes = new Map(world.map((country) => [String(country.id), country as unknown as GeoJSON.Feature]));
      let fine: typeof world | null = null;
      const setUp = () => {
        const context = canvas.getContext("2d");
        const box = canvas.getBoundingClientRect(), height = box.height;
        if (!context || !box.width || !height) return;
        width = box.width;
        const ratio = Math.min(3, window.devicePixelRatio || 1);
        canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
        const style = getComputedStyle(canvas), dark = document.documentElement.classList.contains("dark");
        const color = (name: string, fallback: string) => {
          context.fillStyle = fallback;
          context.fillStyle = style.getPropertyValue(name).trim() || fallback;
          return context.fillStyle;
        };
        const sea = color("--map-sea", dark ? "#13273d" : "#bfe0f3"), land = color("--map-land", dark ? "#46525d" : "#fdfbf4"), border = color("--map-border", "#94a3b8");
        const good = color("--success", "#15803d"), bad = color("--danger", "#dc2626"), line = color("--primary", "#2563eb");
        const edge = dark ? "#0f172a" : "#ffffff";

        const projection = geoNaturalEarth1().rotate([-11, 0]);
        const spots = [...runMarks.flatMap((mark) => [...mark.at, ...(mark.from ? [mark.from] : [])]), ...stops].map(([lat, lng]) => [lng, lat] as [number, number]);
        // The whole inhabited world, or the region a run stayed in. A place near a pole pushes the edge outwards, with room for its dot.
        const north = Math.min(90, Math.max(72, ...spots.map(([, lat]) => lat + 6))), south = Math.max(-90, Math.min(-54, ...spots.map(([, lat]) => lat - 6)));
        const rim = north > 84 || south < -84 ? 9 : 4;
        const world2: [number, number][] = [[-168, north], [-168, south], [178, north], [178, south]];
        const fit = (points: [number, number][], pad: number) => projection.fitExtent([[pad, pad], [width - pad, height - pad]], { type: "MultiPoint", coordinates: points });
        fit(world2, rim);
        const widest = projection.scale(), closest = widest * (runMarks.some((mark) => mark.countries.length) ? CLOSEST.countries : CLOSEST.places);
        if (spots.length > 1) {
          const flat = spots.map((spot) => projection(spot)!), xs = flat.map(([x]) => x), ys = flat.map(([, y]) => y);
          const middle = projection.invert!([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2])!;
          fit(spots, Math.min(width, height) * 0.24);
          if (projection.scale() < widest * 1.25) fit(world2, rim);
          else if (projection.scale() > closest) {
            // Also when every question was about one and the same place, which has no width to fit.
            const at = projection.scale(closest).translate([0, 0])(middle)!;
            projection.translate([width / 2 - at[0], height / 2 - at[1]]);
          }
        }
        const draw = geoPath(projection, context);
        // Close up, the coarse borders would show their corners. The finer ones follow as soon as they are there.
        const close = projection.scale() > widest * (CLOSEST.countries + 0.5);
        if (close && !fine) void loadCountries("50m").then((list) => { if (live && !fine) { fine = list; setUp(); } }).catch(() => undefined);
        const lands = ((close && fine) || world) as unknown as GeoJSON.Feature[];
        // The land does not change while the marks appear.
        const base = document.createElement("canvas");
        base.width = canvas.width; base.height = canvas.height;
        const ground = base.getContext("2d")!, drawBase = geoPath(projection, ground);
        ground.scale(ratio, ratio);
        ground.fillStyle = sea; ground.fillRect(0, 0, width, height);
        ground.beginPath(); drawBase(graticule); ground.strokeStyle = dark ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.5)"; ground.lineWidth = 0.7; ground.stroke();
        ground.beginPath(); drawBase({ type: "FeatureCollection", features: lands }); ground.fillStyle = land; ground.fill();
        ground.strokeStyle = border; ground.lineWidth = close ? 0.9 : 0.45; ground.stroke();

        redraw = (elapsed) => {
          const time = still ? Infinity : elapsed;
          context.setTransform(1, 0, 0, 1, 0, 0);
          context.drawImage(base, 0, 0);
          context.setTransform(ratio, 0, 0, ratio, 0, 0);
          context.lineCap = context.lineJoin = "round";
          if (stops.length > 1) {
            const shown = Math.min(1, time / 1400) * (stops.length - 1), whole = Math.floor(shown);
            const way = stops.slice(0, whole + 1).map(([lat, lng]) => [lng, lat]);
            if (whole < stops.length - 1) way.push([stops[whole][1] + (stops[whole + 1][1] - stops[whole][1]) * (shown - whole), stops[whole][0] + (stops[whole + 1][0] - stops[whole][0]) * (shown - whole)]);
            context.beginPath(); draw({ type: "LineString", coordinates: way });
            context.strokeStyle = edge; context.lineWidth = 4.5; context.stroke(); context.strokeStyle = line; context.lineWidth = 2.4; context.stroke();
          }
          runMarks.forEach((mark, index) => {
            const grown = Math.min(1, Math.max(0, (time - index * STEP_MS) / GROW_MS));
            if (!grown) return;
            const pop = 1 + Math.sin(grown * Math.PI) * 0.5;
            context.fillStyle = mark.good ? good : bad;
            context.globalAlpha = grown;
            for (const code of mark.countries) { const shape = shapes.get(code); if (shape) { context.beginPath(); draw(shape); context.fill(); context.strokeStyle = edge; context.lineWidth = 0.6; context.stroke(); } }
            context.globalAlpha = 1;
            if (mark.from) {
              const [a, b] = [mark.from, mark.at[0]].map(([lat, lng]) => [lng, lat] as [number, number]);
              context.beginPath(); draw({ type: "LineString", coordinates: [a, b] });
              context.setLineDash([1, 5]); context.strokeStyle = dark ? "#e2e8f0" : "#334155"; context.lineWidth = 2; context.stroke(); context.setLineDash([]);
              const spot = projection(a);
              if (spot) { context.beginPath(); context.arc(spot[0], spot[1], 3.4, 0, 7); context.fillStyle = edge; context.fill(); context.strokeStyle = dark ? "#e2e8f0" : "#334155"; context.lineWidth = 1.8; context.stroke(); }
            }
            for (const [lat, lng] of mark.at) {
              const shape = mark.countries.length === 1 ? shapes.get(mark.countries[0]) : undefined;
              const bounds = shape && draw.bounds(shape);
              if (bounds && Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) > 11) continue;
              const spot = projection([lng, lat]);
              if (!spot) continue;
              context.beginPath(); context.arc(spot[0], spot[1], (mark.countries.length ? 3.6 : 5) * pop, 0, 7);
              context.fillStyle = mark.good ? good : bad; context.fill(); context.strokeStyle = edge; context.lineWidth = 1.6; context.stroke();
            }
          });
          return time < Math.max(1400, runMarks.length * STEP_MS + GROW_MS);
        };
        if (!frame) frame = requestAnimationFrame(loop);
      };
      setUp();
      const observer = new ResizeObserver(() => { if (Math.abs(canvas.getBoundingClientRect().width - width) > 1) setUp(); });
      observer.observe(canvas);
      const theme = new MutationObserver(setUp);
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      stop = () => { observer.disconnect(); theme.disconnect(); };
    }).catch(() => undefined);
    return () => { live = false; stop(); cancelAnimationFrame(frame); };
  }, [key]);
  return <canvas ref={ref} aria-hidden="true" className={cn("map-sea block w-full", className)} />;
}
