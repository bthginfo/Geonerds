"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath, type GeoProjection } from "d3-geo";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { getCountryByCca3 } from "@/data/countries";
import { featuresByCcn3, loadCountries, type CountryFeature } from "@/lib/geo";
import { haptic } from "@/lib/haptics";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { Frame } from "../lore";
import type { Puzzle } from "../puzzles";
import type { HouseType } from "../street-art";
import { PAINTS } from "../street";
import css from "../street.module.css";
import type { Texts } from "../texts";

export interface Outcome { good: boolean; /** 0 to 1, for the points. */ quality: number; picked?: { label: string; flag?: string } }
export interface BoardProps<P extends Puzzle = Puzzle> {
  puzzle: P;
  onDone: (outcome: Outcome) => void;
  /** Is there an outcome yet? Then the picture shows the solution. */
  done: boolean;
}

interface Door { house: HouseType; locale: Locale; texts: Texts; reduced: boolean; dock: React.ReactNode }
export const DoorContext = createContext<Door | null>(null);
export const useDoor = () => useContext(DoorContext)!;

/** Walls and window frames as seen from close by. Dark enough for white text in every theme. */
const bricks = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="48"><path d="M0 .5h96M0 24.5h96M24.5 0v24M72.5 24v24" stroke="#000" stroke-opacity=".22" stroke-width="2"/></svg>')}")`;
const planks = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="54"><path d="M0 1h200" stroke="#000" stroke-opacity=".2" stroke-width="2"/></svg>')}")`;
const WALLS: Record<HouseType, { wall: string; pattern?: string; frame: string }> = {
  brick: { wall: "#6b2a24", pattern: bricks, frame: "#d9bd8b" }, timber: { wall: "#5b4632", frame: "#8a5a34" }, bell: { wall: "#1b5358", frame: "#efe3c8" }, mansard: { wall: "#4b3160", pattern: planks, frame: "#e6cfae" },
};
export const wallStyle = (house: HouseType) => ({ "--wall": WALLS[house].wall, "--wall-pattern": WALLS[house].pattern ?? "none", "--frame": WALLS[house].frame, "--paint": PAINTS[house] }) as React.CSSProperties;

const SILL_SNOW = <svg viewBox="0 0 400 15" preserveAspectRatio="none" aria-hidden><path d="M0 15C2 5 14 3 40 4C80 0 130 6 180 3C230 0 280 6 330 3C370 2 396 4 400 15Z" fill="#f3f7ff" /></svg>;

/** One open window with a picture in it, and the question with its controls below or beside it. */
export function DoorStage({ ask, picture, night = false, children }: { ask: React.ReactNode; picture: React.ReactNode; /** A window looking out into the night instead of a lit room. */ night?: boolean; children?: React.ReactNode }) {
  const { dock } = useDoor(), question = useRef<HTMLHeadingElement>(null), waiting = !dock;
  // Behind a door, the reading starts at the question, and Tab goes on to the answers.
  useEffect(() => { const held = document.activeElement; if (waiting && (!held || held === document.body || held.closest("[inert]"))) question.current?.focus({ preventScroll: true }); }, [waiting]);
  return <div className="play-stage">
    <div className="play-picture"><div className={css.window}><span className={css.wing} /><span className={css.wing} /><div className={cn(css.pane, night && css.night)}>{picture}</div><div className={css.sill}>{SILL_SNOW}</div></div></div>
    <div className="relative flex flex-col gap-3 pt-4 lg:gap-4 lg:pt-0">
      <h2 ref={question} tabIndex={-1} className={cn("text-balance font-display text-xl font-bold leading-snug text-white outline-none transition-opacity duration-200 sm:text-2xl lg:text-[1.7rem]", dock && "max-lg:opacity-0")}>{ask}</h2>
      {/* The dock takes the place of the controls: from the lower edge up on phones, from the question down on desktops. */}
      <div className="lg:relative">
        <div className={cn("flex flex-col gap-3 transition-opacity duration-200", dock && "pointer-events-none opacity-0")} inert={Boolean(dock)}>{children}</div>
        {dock && <div className="absolute inset-x-0 z-20 max-lg:bottom-[calc(-1*max(12px,env(safe-area-inset-bottom)))] lg:top-0">{dock}</div>}
      </div>
    </div>
  </div>;
}

/** The button that hands in an answer. */
export function Check({ children, disabled = false, onClick }: { children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return <Button size="lg" className="w-full" disabled={disabled} onClick={onClick}>{children}</Button>;
}
export function Quiet({ children, disabled = false, onClick }: { children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return <Button size="lg" variant="ghost" className="shrink-0 bg-white/10 px-4 text-white hover:bg-white/20 hover:text-white" disabled={disabled} onClick={onClick}>{children}</Button>;
}
/** Short remarks while a puzzle is going on. Keeps its line, so that nothing moves. */
export const Remark = ({ children }: { children?: React.ReactNode }) => <p role="status" aria-live="polite" className="min-h-[1.45em] text-[15px] leading-snug text-white/90">{children}</p>;

export const flagCode = (cca3: string) => getCountryByCca3(cca3)?.flag ?? "";
export const Flag = ({ cca3, className, style }: { cca3: string; className?: string; style?: React.CSSProperties }) => <FlagImage code={flagCode(cca3)} className={className} style={style} />;
export const tap = () => haptic.tap();

// ── Maps ──────────────────────────────────────────────────────────────

/** Country shapes for the map puzzles; `null` while they load. */
export function useShapes(): { shapes: Map<string, CountryFeature> | null; all: CountryFeature[]; failed: boolean; retry: () => void } {
  const [state, setState] = useState<{ shapes: Map<string, CountryFeature> | null; all: CountryFeature[]; failed: boolean }>({ shapes: null, all: [], failed: false }), [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([featuresByCcn3("50m"), loadCountries("50m")]).then(([shapes, all]) => { if (live) setState({ shapes, all, failed: false }); }, () => { if (live) setState({ shapes: null, all: [], failed: true }); });
    return () => { live = false; };
  }, [round]);
  return { ...state, retry: () => { setState({ shapes: null, all: [], failed: false }); setRound((n) => n + 1); } };
}
export const shapeOf = (shapes: Map<string, CountryFeature>, cca3: string) => { const country = getCountryByCca3(cca3); return country ? shapes.get(String(country.ccn3)) ?? shapes.get(String(country.ccn3).padStart(3, "0")) : undefined; };

export const MAP_W = 400;
/** A flat map of a piece of the world, 400 units wide. What lies around it is drawn too, for windows of another shape. */
export function useMapView(frame: Frame, all: readonly CountryFeature[]) {
  return useMemo(() => {
    const [west, south, east, north] = frame, projection: GeoProjection = geoMercator().rotate([-(west + east) / 2, 0]).scale(1).translate([0, 0]);
    const [left, top] = projection([west, north])!, [right, bottom] = projection([east, south])!, scale = MAP_W / (right - left), height = (bottom - top) * scale;
    projection.scale(scale).translate([-left * scale, -top * scale]).clipExtent([[-MAP_W * 0.9, -height * 0.9], [MAP_W * 1.9, height * 1.9]]);
    const path = geoPath(projection);
    const lands = all.filter((shape) => String(shape.id) !== "010").map((shape) => ({ id: String(shape.id ?? shape.properties.name), d: path(shape as unknown as GeoJSON.Feature) ?? "" })).filter((shape) => shape.d);
    return { projection, height, lands, path };
  }, [frame, all]);
}
export type MapView = ReturnType<typeof useMapView>;

/** Waiting for the map, or offering to try again. */
export function MapWait({ failed, retry }: { failed: boolean; retry: () => void }) {
  const { texts } = useDoor();
  return <div role="status" className="flex flex-col items-center gap-3 p-6 text-center text-[15px] text-white">{failed ? <>{texts.failed}<Button variant="secondary" onClick={retry}>{texts.retry}</Button></> : <><Loader2 className="h-6 w-6 animate-spin" aria-hidden />{texts.loading}</>}</div>;
}
/** Land at night, under snow. */
export const LAND = "#8fa3d6", BORDER = "#5a6cae";
