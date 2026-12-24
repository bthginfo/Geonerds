"use client";

import { useEffect, useId, useState } from "react";
import ratios from "@/data/flag-ratios.json";
import { loadCountries } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { coverBox, indexWorld, type RegionShape, type RegionView, type World } from "./region";

const RATIOS = ratios as Record<string, number>;
const worlds = new Map<"50m" | "10m", World>();

/** The world map, loaded once per page and only when it is `wanted`. */
export function useWorld(resolution: "50m" | "10m" = "50m", wanted = true): { world: World | null; failed: boolean } {
  const [world, setWorld] = useState<World | null>(() => worlds.get(resolution) ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (world || !wanted) return;
    let active = true;
    loadCountries(resolution).then((list) => {
      const loaded = worlds.get(resolution) ?? indexWorld(list);
      worlds.set(resolution, loaded);
      if (active) setWorld(loaded);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [resolution, world, wanted]);
  return { world, failed };
}

/** Size of an element in whole pixels; use the first value as its ref. */
export function useSize<T extends HTMLElement>(): [(element: T | null) => void, { width: number; height: number } | null] {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if (!element) return;
    const read = () => {
      const width = Math.round(element.clientWidth), height = Math.round(element.clientHeight);
      setSize((old) => (old && old.width === width && old.height === height ? old : { width, height }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, size];
}

/** Everything around the countries in play, with the lines of the map. */
export function RegionGround({ view, skip, borders = true }: { view: RegionView; /** Countries the game draws itself. */ skip?: ReadonlySet<string>; /** Off: land and sea only. */ borders?: boolean }) {
  return (
    <g className="pointer-events-none">
      <path d={view.grid} className="map-line" strokeWidth={1} />
      {view.shapes.map((shape, index) => (shape.ccn3 && skip?.has(shape.ccn3) ? null
        : <path key={`${shape.ccn3 ?? "area"}-${index}`} d={shape.d} className={cn("map-land", borders && "map-border")} stroke={borders ? undefined : "var(--map-land)"} strokeWidth={borders ? 0.8 : 1.2} strokeLinejoin="round" />))}
    </g>
  );
}

/** A country painted with its flag. */
export function FlagShape({ shape, flag, view, className }: { shape: Pick<RegionShape, "d" | "box">; flag: string; /** Of a neighbour that runs out of this window, the flag fills the part that can be seen. */ view?: Pick<RegionView, "width" | "height">; className?: string }) {
  const id = useId();
  const [[x0, y0], [x1, y1]] = shape.box;
  const place = coverBox(view ? [[Math.max(0, x0), Math.max(0, y0)], [Math.min(view.width, x1), Math.min(view.height, y1)]] : shape.box, RATIOS[flag] ?? 1.5);
  return (
    <g className={cn("pointer-events-none", className)}>
      <clipPath id={id}><path d={shape.d} /></clipPath>
      <image href={`/flags-true/${flag}.svg`} {...place} preserveAspectRatio="none" clipPath={`url(#${id})`} />
      <path d={shape.d} fill="none" className="stroke-white" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={shape.d} fill="none" className="stroke-slate-800/80" strokeWidth={1.1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </g>
  );
}
