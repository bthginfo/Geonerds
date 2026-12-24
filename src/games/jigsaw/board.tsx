"use client";

import { useId, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { Compass } from "@/components/map/compass";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import type { Country, Difficulty } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FlagShape, RegionGround } from "./region-map";
import { middleOf, placeLabels, sizeOf, widestSpot, type RegionShape, type RegionView, type Spot } from "./region";
import type { CompassSector } from "./puzzle";

/** Pieces without names must not give themselves away by their flag. Red and green stay free for wrong and right. */
const TINTS = [285, 205, 85, 325, 240, 180, 62, 305, 262];
export const pieceTint = (index: number) => `oklch(0.66 0.13 ${TINTS[index % TINTS.length]})`;

/** The outline of a country as a puzzle piece: painted with its flag, or in one colour while its name is secret. */
export function PieceShape({ shape, flag, tint, view }: { shape: Pick<RegionShape, "d" | "box">; flag: string; tint?: string; view?: RegionView }) {
  if (!tint) return <FlagShape shape={shape} flag={flag} view={view} />;
  return (
    <g>
      <path d={shape.d} style={{ fill: tint }} className="stroke-white" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={shape.d} fill="none" className="stroke-slate-800/80" strokeWidth={1.1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

/** A piece in the tray, always the same size, however large the country is. */
export function PieceThumb({ shape, flag, tint, className }: { shape: Pick<RegionShape, "d" | "box">; flag: string; tint?: string; className?: string }) {
  const [[x0, y0], [x1, y1]] = shape.box, pad = Math.max(x1 - x0, y1 - y0) * 0.04 + 0.2;
  return (
    <svg viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`} className={cn("overflow-visible", className)} aria-hidden>
      <PieceShape shape={shape} flag={flag} tint={tint} />
    </svg>
  );
}

const SECTOR_ANGLE: Record<CompassSector, number> = { E: 0, SE: 45, S: 90, SW: 135, W: 180, NW: 225, N: 270, NE: 315 };

function wedge([x, y]: Spot, sector: CompassSector, radius: number): string {
  const middle = (SECTOR_ANGLE[sector] * Math.PI) / 180, half = Math.PI / 8;
  const at = (angle: number) => `${x + Math.cos(angle) * radius},${y + Math.sin(angle) * radius}`;
  return `M${x},${y}L${at(middle - half)}A${radius},${radius} 0 0 1 ${at(middle + half)}Z`;
}

/** The real map with a gap where the neighbours belong. */
export function JigsawBoard({ view, anchor, neighbours, placed, latest, difficulty, complete, hint, hintCode, miss, cursor }: {
  view: RegionView;
  anchor: Country;
  neighbours: readonly Country[];
  placed: ReadonlySet<string>;
  /** The piece placed last: named and marked for a moment. */
  latest: string | null;
  difficulty: Difficulty;
  complete: boolean;
  hint: CompassSector | null;
  hintCode: string | null;
  /** Where a piece was dropped wrongly. */
  miss: { at: Spot; id: number } | null;
  /** Aim for the keyboard. */
  cursor: Spot | null;
}) {
  const { locale } = useT();
  const still = useReducedMotion();
  const hatch = useId();
  const all = useMemo(() => [anchor, ...neighbours], [anchor, neighbours]);
  const skip = useMemo(() => new Set(all.map((country) => String(country.ccn3))), [all]);
  const spots = useMemo(() => new Map(all.flatMap((country) => {
    const shape = view.byId.get(String(country.ccn3));
    return shape ? [[country.cca3, widestSpot(shape, view.width, view.height, 16).at] as const] : [];
  })), [all, view]);
  const wide = view.width > 560;
  const labels = useMemo(() => {
    const list = all.filter((country) => country === anchor || (placed.has(country.cca3) && (wide || complete || country.cca3 === latest)))
      .flatMap((country) => { const at = spots.get(country.cca3); return at ? [{ country, at, width: countryName(country, locale).length * 7 + 20, height: 24 }] : []; });
    const places = placeLabels(list, view.width, view.height);
    return list.map(({ country }, index) => ({ country, at: places[index] }));
  }, [all, anchor, placed, wide, complete, latest, spots, view, locale]);
  const home = view.byId.get(String(anchor.ccn3)), centre = home ? middleOf(home.box) : ([view.width / 2, view.height / 2] as Spot);
  const pulse = latest ? spots.get(latest) : undefined;
  const hard = difficulty === "hard";

  return (
    <>
      <svg width={view.width} height={view.height} className="pointer-events-none absolute inset-0 block" aria-hidden>
        <defs>
          <pattern id={hatch} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={8} height={8} style={{ fill: "color-mix(in oklch, var(--primary) 7%, var(--map-land))" }} />
            <path d="M0,0V8" className="stroke-primary/45" strokeWidth={2.4} />
          </pattern>
        </defs>
        <RegionGround view={view} skip={skip} borders={!hard} />
        {/* First the whole gap as one hatched area, then, on easy, the lines between the places. */}
        {neighbours.map((country) => {
          const shape = view.byId.get(String(country.ccn3));
          return shape && !placed.has(country.cca3) && <path key={country.cca3} d={shape.d} fill={hard ? "var(--map-land)" : `url(#${hatch})`} stroke={hard ? "var(--map-land)" : "none"} strokeWidth={1.6} strokeLinejoin="round" />;
        })}
        {difficulty === "easy" && neighbours.map((country) => {
          const shape = view.byId.get(String(country.ccn3));
          return shape && !placed.has(country.cca3) && <path key={country.cca3} d={shape.d} fill="none" className="stroke-primary" strokeWidth={1.7} strokeDasharray="5 4" strokeLinejoin="round" />;
        })}
        {hint && (difficulty === "easy" && hintCode && view.byId.get(String(neighbours.find((country) => country.cca3 === hintCode)?.ccn3))
          ? <motion.path d={view.byId.get(String(neighbours.find((country) => country.cca3 === hintCode)?.ccn3))!.d} className="fill-amber-400 stroke-amber-500" strokeWidth={2.5} animate={still ? undefined : { opacity: [0.75, 0.3, 0.75] }} transition={{ duration: 1.1, repeat: Infinity }} />
          : <path d={wedge(centre, hint, view.width + view.height)} className="fill-amber-400/30 stroke-amber-500" strokeWidth={1.5} strokeDasharray="6 5" />)}
        {neighbours.map((country) => {
          const shape = view.byId.get(String(country.ccn3));
          return shape && placed.has(country.cca3) && <FlagShape key={country.cca3} shape={shape} flag={country.flag} view={view} />;
        })}
        {home && <path d={home.d} className="fill-primary stroke-white" strokeWidth={2.2} strokeLinejoin="round" />}
        {/* States a few pixels wide would be lost under their neighbours. */}
        {neighbours.map((country) => {
          const shape = view.byId.get(String(country.ccn3));
          if (!shape || sizeOf(shape.box) >= 15 || !(placed.has(country.cca3) || difficulty === "easy")) return null;
          const [x, y] = middleOf(shape.box);
          return <circle key={country.cca3} cx={x} cy={y} r={10} className={placed.has(country.cca3) ? "fill-success/80 stroke-white" : "fill-primary/15 stroke-primary"} strokeWidth={2} strokeDasharray={placed.has(country.cca3) ? undefined : "4 3"} />;
        })}
        {pulse && !still && <motion.circle key={latest} cx={pulse[0]} cy={pulse[1]} fill="none" className="stroke-success" strokeWidth={4} initial={{ r: 10, opacity: 0.9 }} animate={{ r: 52, opacity: 0 }} transition={{ duration: 0.55, ease: "easeOut" }} />}
        {cursor && <g><circle cx={cursor[0]} cy={cursor[1]} r={11} className="fill-amber-400/30 stroke-amber-500" strokeWidth={2.5} /><path d={`M${cursor[0] - 18},${cursor[1]}h36M${cursor[0]},${cursor[1] - 18}v36`} className="stroke-amber-600" strokeWidth={2} /></g>}
      </svg>
      {labels.map(({ country, at }) => (
        <span key={country.cca3} aria-hidden style={{ left: at[0], top: at[1] }} className={cn("pointer-events-none absolute flex h-6 -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-bold leading-none shadow-[0_1px_4px_oklch(0.2_0.03_255/.45)]", country === anchor ? "bg-primary text-primary-foreground" : country.cca3 === latest ? "tile-pop bg-success text-white dark:text-emerald-950" : "bg-card text-foreground")}>
          {countryName(country, locale)}
        </span>
      ))}
      {miss && <span key={miss.id} aria-hidden style={{ left: miss.at[0], top: miss.at[1] }} className="pointer-events-none absolute -ml-4 -mt-4"><span className="animate-shake grid h-8 w-8 place-items-center rounded-full bg-danger text-white shadow-lg dark:text-red-950"><X className="h-5 w-5" strokeWidth={3} /></span></span>}
      <Compass />
    </>
  );
}
