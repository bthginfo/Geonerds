"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import ratios from "@/data/flag-ratios.json";
import { FlagShape, RegionGround } from "@/games/jigsaw/region-map";
import { useT } from "@/i18n/I18nProvider";
import type { Point } from "@/lib/draw-score";
import type { Difficulty } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fitOnto, boxOf, partsOf, penPath, shapePath, SHEET, type Sketch } from "./sketch";
import type { SheetView } from "./sheet-view";

const RATIOS = ratios as Record<string, number>;
const VIEW = `0 0 ${SHEET} ${SHEET}`;
/** The reveal, in seconds: the sketch moves over the country, the real line draws itself, the common part turns green. */
export const REVEAL = { line: 0.4, lineFor: 0.85, fill: 1, dock: 1250 };

/** Squared paper; a large square is a round number of kilometres. */
function Paper({ size }: { size: number }) {
  const start = (SHEET % size) / 2, lines = (step: number, every: number) => {
    let d = "";
    for (let i = -5; start + i * step < SHEET; i++) {
      const at = Math.round((start + i * step) * 10) / 10;
      if (at > 0 && (every === 1 || ((i % every) + every) % every)) d += `M${at},0V${SHEET}M0,${at}H${SHEET}`;
    }
    return d;
  };
  return (
    <g fill="none">
      <path d={lines(size / 5, 5)} strokeWidth={0.7} className="stroke-[oklch(0.915_0.028_235)] dark:stroke-[oklch(0.3_0.05_255)]" />
      <path d={lines(size, 1)} strokeWidth={1} className="stroke-[oklch(0.835_0.055_236)] dark:stroke-[oklch(0.375_0.07_252)]" />
    </g>
  );
}

function FlagMark({ code, at, width = 25 }: { code: string; at: Point; width?: number }) {
  const ratio = RATIOS[code] ?? 1.5, w = Math.min(width, 18 * ratio), h = w / ratio;
  return <g transform={`translate(${at[0] - w / 2},${at[1] - h / 2})`}><rect x={-1.5} y={-1.5} width={w + 3} height={h + 3} rx={2.5} className="fill-white" /><rect x={-1.5} y={-1.5} width={w + 3} height={h + 3} rx={2.5} fill="none" stroke="rgb(15 23 42 / .45)" strokeWidth={0.8} /><image href={`/flags-true/${code}.svg`} width={w} height={h} /></g>;
}

/** Kilometres, north and the capital: always on top. */
function Marks({ sheet, capital }: { sheet: SheetView; capital: { at: Point; name: string } | null }) {
  const { locale } = useT();
  const { km, size } = sheet.squares, x = Math.max(12, (SHEET % size) / 2);
  const right = capital && capital.at[0] > SHEET * 0.66;
  return (
    <g className="pointer-events-none">
      <g transform={`translate(${x},${SHEET - 14})`} className="fill-foreground">
        <rect x={-6} y={-19} width={Math.max(size, 42) + 12} height={27} rx={6} className="fill-[oklch(0.992_0.006_232)] dark:fill-[oklch(0.235_0.045_256)]" opacity={0.86} />
        <rect width={size / 2} height={3.4} /><rect x={size / 2} width={size / 2} height={3.4} fillOpacity={0.35} />
        <text y={-5} className="font-sans text-[10.5px] font-bold">{new Intl.NumberFormat(locale).format(km)} km</text>
      </g>
      <g transform={`translate(${SHEET - 22},24)`} className="fill-foreground"><path d="M0,-12L5,4L0,0.6L-5,4Z" /><text y={15.5} textAnchor="middle" className="font-sans text-[10.5px] font-bold">N</text></g>
      {capital && (
        <g transform={`translate(${capital.at[0]},${capital.at[1]})`}>
          <circle r={5.2} className="fill-white stroke-slate-900" strokeWidth={1.4} /><circle r={2.3} className="fill-slate-900" />
          <text x={right ? -9 : 9} y={4} textAnchor={right ? "end" : "start"} className="fill-foreground font-sans text-[12px] font-bold [paint-order:stroke] stroke-[oklch(0.992_0.006_232)] dark:stroke-[oklch(0.235_0.045_256)]" strokeWidth={3} strokeLinejoin="round">{capital.name}</text>
        </g>
      )}
    </g>
  );
}

const layer = "pointer-events-none absolute inset-0 h-full w-full";

/** The paper, the pen line and, once the drawing is handed in, the map underneath. */
export function DrawingSheet({ sheet, difficulty, capital, sketch, live, cursor, result, className, ...events }: {
  sheet: SheetView;
  difficulty: Difficulty;
  capital: { at: Point; name: string } | null;
  sketch: Sketch;
  /** The stroke being drawn, updated without rendering. */
  live: React.RefObject<SVGPathElement | null>;
  /** Pen for the arrow keys. */
  cursor: { at: Point; down: boolean } | null;
  result: "drawn" | "shown" | null;
} & React.HTMLAttributes<HTMLDivElement>) {
  const id = useId(), still = useReducedMotion();
  const { strokes, bridges } = partsOf(sketch.closed ? [] : sketch.points);
  const early = difficulty === "easy", drawn = result === "drawn" && sketch.points.length > 2;
  const place = drawn ? fitOnto(sheet.box, boxOf(sketch.points)) : null, width = 4.4 / Math.max(1, place?.scale ?? 1);
  const fitted = place ? shapePath(sketch.points.map(([x, y]) => [x * place.scale + place.x, y * place.scale + place.y])) : "";
  const [[x0, y0], [x1, y1]] = sheet.box, home = new Set([String(sheet.country.ccn3)]);
  const appear = (delay: number, duration = 0.45) => ({ initial: { opacity: 0 }, animate: { opacity: 1 }, transition: still ? { duration: 0 } : { delay, duration } });
  return (
    <div
      {...events}
      className={cn("relative aspect-square touch-none select-none overflow-hidden rounded-2xl bg-[oklch(0.992_0.006_232)] shadow-[0_0_0_1px_oklch(0.6_0.05_240/.3),0_18px_40px_-22px_oklch(0.25_0.06_250/.55)] outline-none focus-visible:ring-4 focus-visible:ring-ring dark:bg-[oklch(0.235_0.045_256)]", !result && "cursor-crosshair", className)}
    >
      <svg viewBox={VIEW} className={layer} aria-hidden>
        <Paper size={sheet.squares.size} />
        {early && (
          <>
            <filter id={`${id}b`}><feGaussianBlur stdDeviation={9} /></filter>
            <mask id={`${id}m`}><rect width={SHEET} height={SHEET} fill="white" /><rect x={x0 - 9} y={y0 - 9} width={x1 - x0 + 18} height={y1 - y0 + 18} rx={14} fill="black" stroke="black" strokeWidth={8} filter={`url(#${id}b)`} /></mask>
            <g mask={`url(#${id}m)`}>
              <rect width={SHEET} height={SHEET} fill="var(--map-sea)" opacity={0.55} />
              <RegionGround view={sheet.view} skip={home} />
            </g>
            {sheet.neighbours.map(({ country, at, early: outside }) => outside && <FlagMark key={country.cca3} code={country.flag} at={at} />)}
          </>
        )}
      </svg>

      {result && (
        <motion.div className="map-sea absolute inset-0" {...appear(0.55, 0.7)}>
          <svg viewBox={VIEW} className={layer} aria-hidden>
            <RegionGround view={sheet.view} />
          </svg>
        </motion.div>
      )}

      {/* Its own layer: only this one is painted again while the pen moves. */}
      <svg
        viewBox={VIEW} aria-hidden
        className={cn(layer, "will-change-transform motion-safe:transition-transform motion-safe:duration-500")}
        style={place ? { transformOrigin: "0 0", transform: `translate(${(place.x / SHEET) * 100}%, ${(place.y / SHEET) * 100}%) scale(${place.scale})` } : undefined}
      >
        <path d={shapePath(sketch.points)} className={cn("fill-primary transition-[fill-opacity]", result ? "[fill-opacity:0]" : sketch.closed ? "[fill-opacity:.16]" : "[fill-opacity:.06]")} />
        {!result && bridges.map(([a, b], i) => <path key={i} d={`M${a}L${b}`} className="stroke-primary" strokeWidth={1.6} strokeDasharray="1 6" strokeLinecap="round" fill="none" />)}
        <g className={cn("fill-primary transition-opacity duration-500", drawn && "opacity-0 motion-safe:delay-1000")}>
          {strokes.map((stroke, i) => <path key={i} d={penPath(stroke, width)} />)}
          {/* Once the shape is closed, the line has no ends any more. */}
          {sketch.closed && <path d={shapePath(sketch.points)} fill="none" className="stroke-primary" strokeWidth={width} strokeLinejoin="round" />}
        </g>
        <path ref={live} className="fill-primary" />
        {cursor && <g transform={`translate(${cursor.at})`}><circle r={9} fill="none" strokeWidth={2} className="stroke-foreground" /><circle r={cursor.down ? 5 : 1.8} className="fill-foreground" /></g>}
      </svg>

      {result && (
        <svg viewBox={VIEW} className={layer} aria-hidden>
          {drawn ? (
            <>
              <clipPath id={`${id}c`}><path d={fitted} /></clipPath>
              <motion.path d={fitted} className="fill-danger [fill-opacity:.3]" {...appear(REVEAL.fill)} />
              <motion.path d={sheet.outline} fillRule="evenodd" className="fill-[var(--map-land)]" {...appear(REVEAL.fill)} />
              <motion.g {...appear(REVEAL.fill)}><path d={sheet.outline} fillRule="evenodd" clipPath={`url(#${id}c)`} className="fill-success [fill-opacity:.62]" /></motion.g>
              <motion.path d={fitted} fill="none" className="stroke-primary" strokeWidth={2} strokeDasharray="5 4" {...appear(REVEAL.fill)} />
            </>
          ) : <motion.g {...appear(0.7)}><FlagShape shape={{ d: sheet.outline, box: [[x0, y0], [x1, y1]] }} flag={sheet.country.flag} /></motion.g>}
          <motion.path
            d={sheet.outline} fill="none" className="stroke-slate-950 dark:stroke-white" strokeWidth={2.6} strokeLinejoin="round"
            initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: drawn ? REVEAL.line : 0.1, duration: REVEAL.lineFor, ease: "easeInOut" }}
          />
          {sheet.neighbours.map(({ country, at, early: outside }) => <motion.g key={country.cca3} {...appear(early && outside ? 0 : 0.8)}><FlagMark code={country.flag} at={at} /></motion.g>)}
        </svg>
      )}
      <svg viewBox={VIEW} className={layer} aria-hidden><Marks sheet={sheet} capital={capital} /></svg>
    </div>
  );
}
