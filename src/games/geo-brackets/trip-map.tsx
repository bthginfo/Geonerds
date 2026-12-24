"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { motion, useReducedMotion } from "framer-motion";
import { getCountryByCca3 } from "@/data/countries";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { cn } from "@/lib/utils";

/** The world is drawn once at this size; the view on it only moves and scales. */
const W = 400;
const H = 208;
/** More would show how coarse the small map is. */
const MAX_ZOOM = 3.4;

type Box = [x0: number, y0: number, x1: number, y1: number];

/** Fetches the small world early, so that the first answer finds its place at once. */
export function preloadTripMap() {
  void loadCountries("110m").catch(() => undefined);
}

/**
 * The trip on the map: every solved country lights up, solved stops get their
 * number, and once the trip is complete the map moves in and draws the route.
 */
export function TripMap({ stops, lit, className }: {
  /** Country of each stop, null while it is unsolved. */
  stops: readonly (string | null)[];
  /** Countries that came up on the way, newest last. */
  lit: readonly string[];
  className?: string;
}) {
  const reduced = useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: W, h: H });
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  useEffect(() => {
    let active = true;
    loadCountries("110m").then((list) => { if (active) setFeatures(list); }).catch(() => undefined);
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      if (w && h) setSize({ w, h });
    });
    if (frame.current) observer.observe(frame.current);
    return () => { active = false; observer.disconnect(); };
  }, []);

  const world = useMemo(() => {
    if (!features) return null;
    const projection = geoNaturalEarth1().rotate([-11, 0]).fitExtent([[4, 4], [W - 4, H - 4]], { type: "MultiPoint", coordinates: [[11 - 179, 0], [11 + 179, 0], [11, 82], [11, -56]] });
    const path = geoPath(projection).digits(1);
    // Without Antarctica, which would only be a bar along the lower edge.
    const shapes = new Map(features.filter((feature) => feature.id !== "010").map((feature) => [String(feature.id), path(feature.geometry) ?? ""]));
    return { projection, path, shapes, land: [...shapes.values()].join("") };
  }, [features]);

  const place = (cca3: string) => {
    const country = getCountryByCca3(cca3);
    const at = country?.latlng && world ? world.projection([country.latlng[1], country.latlng[0]]) : null;
    return { shape: (country?.ccn3 && world?.shapes.get(String(country.ccn3))) || "", at, latlng: country?.latlng ?? null };
  };

  const arrived = stops.every(Boolean);
  const legs = arrived && world ? stops.slice(1).flatMap((to, index) => {
    const from = stops[index];
    const a = from && place(from).latlng;
    const b = to && place(to).latlng;
    if (!a || !b) return [];
    const line = { type: "LineString" as const, coordinates: [[a[1], a[0]], [b[1], b[0]]] };
    return [{ key: `${index}-${from}-${to}`, d: world.path(line) ?? "", bounds: world.path.bounds(line), delay: 0.55 + index * 0.55 }];
  }) : [];

  const whole = Math.min(size.w / W, size.h / H);
  const view = (([x0, y0, x1, y1]: Box) => {
    const k = Math.min(whole * MAX_ZOOM, (size.w - 64) / Math.max(1, x1 - x0), (size.h - 56) / Math.max(1, y1 - y0));
    return { k, x: size.w / 2 - (k * (x0 + x1)) / 2, y: size.h / 2 - (k * (y0 + y1)) / 2 };
  });
  const trip = legs.length ? view([
    Math.min(...legs.map((leg) => leg.bounds[0][0])), Math.min(...legs.map((leg) => leg.bounds[0][1])),
    Math.max(...legs.map((leg) => leg.bounds[1][0])), Math.max(...legs.map((leg) => leg.bounds[1][1])),
  ]) : null;
  const { k, x, y } = trip && trip.k > whole ? trip : { k: whole, x: (size.w - whole * W) / 2, y: (size.h - whole * H) / 2 };
  const glide = "transition-transform duration-1000 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none";

  return (
    <div ref={frame} className={cn("map-sea overflow-hidden", className)}>
      <svg viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden className="block h-full w-full">
        {world && (
          <g className={glide} style={{ transform: `translate(${x}px, ${y}px) scale(${k})` }}>
            <path d={world.land} className="map-land map-border" strokeWidth=".6" vectorEffect="non-scaling-stroke" />
            {[...new Set(lit)].map((code) => {
              const { shape, at } = place(code);
              return (
                <motion.g key={code} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} className="fill-primary">
                  {shape ? <path d={shape} className="opacity-70" /> : at && <circle cx={at[0]} cy={at[1]} r={3 / k} className="opacity-85" />}
                </motion.g>
              );
            })}
            {legs.map((leg) => (
              <motion.path
                key={leg.key} d={leg.d} fill="none" className="stroke-primary" strokeWidth={2.5 / k} strokeLinecap="round"
                initial={reduced ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                transition={{ pathLength: { duration: 0.6, delay: leg.delay, ease: "easeInOut" }, opacity: { duration: 0.01, delay: leg.delay } }}
              />
            ))}
            {stops.map((code, index) => {
              const at = code && place(code).at;
              if (!at) return null;
              return (
                <g key={index} transform={`translate(${at[0]} ${at[1]})`}>
                  <g className={glide} style={{ transform: `scale(${1 / k})` }}>
                    <motion.g initial={reduced ? false : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 20 }}>
                      <circle r="10" className="fill-primary stroke-card" strokeWidth="2" />
                      <text y="4.4" textAnchor="middle" className="fill-primary-foreground font-display text-[12.5px] font-bold">{index + 1}</text>
                    </motion.g>
                  </g>
                </g>
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
}
