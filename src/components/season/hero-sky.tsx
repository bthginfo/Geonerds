"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { useSeason } from "@/hooks/use-season";
import type { Season } from "@/lib/season";
import { useSettings } from "@/store/settings";
import type { SkyScene } from "./sky/kit";

/** What moves behind the hero, loaded only on the days of the festival. */
const SCENES: Record<Season, () => Promise<{ default: SkyScene }>> = {
  holiday: () => import("./sky/snow"),
  newyear: () => import("./sky/fireworks"),
  lunar: () => import("./sky/lanterns"),
  ramadan: () => import("./sky/stars"),
  valentine: () => import("./sky/hearts"),
  holi: () => import("./sky/powder"),
  easter: () => import("./sky/petals"),
  april: () => import("./sky/fish"),
  midsummer: () => import("./sky/seeds"),
  diwali: () => import("./sky/lamps"),
  halloween: () => import("./sky/bats"),
  advent: () => import("./sky/village"),
};

/** Snow, fireworks, petals or lanterns behind the text of the home hero. Nothing moves for people who prefer that. */
export function HeroSky() {
  const season = useSeason();
  const festive = useSettings((state) => state.festive);
  const reduced = useReducedMotion();
  return season && festive ? <Sky key={season} season={season} reduced={reduced ?? false} /> : null;
}

function Sky({ season, reduced }: { season: Season; reduced: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let stop: (() => void) | undefined, live = true;
    // Without the scene the hero is simply calm.
    SCENES[season]().then((scene) => { if (live && canvas.current) stop = scene.default(canvas.current, reduced); }).catch(() => undefined);
    return () => { live = false; stop?.(); };
  }, [season, reduced]);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
