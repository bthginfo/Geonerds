"use client";

import { useRef, useState } from "react";
import type { Spot } from "@/games/jigsaw/region";
import { isArrow, partOf, pathsThrough, type Wind } from "./compass";
import { readingOrder, type Land, type Plane } from "./plane";

/**
 * The countries as buttons, for the keyboard and for screen readers. They lie
 * over the map without taking any touches; the stage draws which one has the focus.
 */
export function LandButtons({ plane, places, label, labelOf, onFocus, onPick }: {
  plane: Plane;
  /** Middles of the countries on the screen. */
  places: ReadonlyMap<string, Spot>;
  label: string;
  labelOf: (code: string, place: { index: number; all: number; part: Wind | null }) => string;
  onFocus: (code: string | null) => void;
  onPick: (code: string) => void;
}) {
  const [lands] = useState(() => readingOrder(plane)), [paths] = useState(() => pathsThrough(lands));
  const [current, setCurrent] = useState(() => middleOne(lands)?.code ?? null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const walk = (event: React.KeyboardEvent, land: Land) => {
    if (!isArrow(event.key) || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    const next = paths.get(land)?.[event.key];
    if (next?.code) buttons.current.get(next.code)?.focus({ preventScroll: true });
  };

  return (
    <div role="group" aria-label={label} data-lands className="pointer-events-none absolute inset-0 overflow-hidden">
      {lands.map((land, index) => {
        const code = land.code!, at = places.get(code);
        return (
          <button
            key={code} type="button" ref={(element) => { if (element) buttons.current.set(code, element); else buttons.current.delete(code); }}
            tabIndex={code === current ? 0 : -1} data-land={code}
            className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 opacity-0" style={{ left: at?.[0] ?? 0, top: at?.[1] ?? 0 }}
            aria-label={labelOf(code, { index: index + 1, all: lands.length, part: partOf(land.at, plane.region) })}
            onFocus={() => { setCurrent(code); onFocus(code); }} onBlur={() => onFocus(null)}
            onKeyDown={(event) => walk(event, land)} onClick={() => onPick(code)}
          />
        );
      })}
    </div>
  );
}

const middleOne = (lands: readonly Land[]) => lands.reduce<Land | null>((best, land) => (!best || Math.hypot(...land.at) < Math.hypot(...best.at) ? land : best), null);
