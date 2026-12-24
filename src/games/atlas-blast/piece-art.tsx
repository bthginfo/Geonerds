"use client";

import type { CSSProperties } from "react";
import ratios from "@/data/flag-ratios.json";
import { cn } from "@/lib/utils";
import { OUTLINE_UNITS, type PieceShape } from "./engine";

/** Tints of a political map. A country keeps its colour until its name is known, then it shows its flag. */
const TINTS = [
  "oklch(0.87 0.1 92)", "oklch(0.81 0.12 138)", "oklch(0.78 0.12 42)", "oklch(0.8 0.09 318)",
  "oklch(0.86 0.1 70)", "oklch(0.79 0.11 12)", "oklch(0.84 0.12 115)",
];
const landTint = (cca3: string) => TINTS[[...cca3].reduce((sum, letter) => sum * 7 + letter.charCodeAt(0), 0) % TINTS.length];

/** Sides on which the land ends. */
export interface Coast { t: boolean; r: boolean; b: boolean; l: boolean }

const BORDER = "oklch(0.27 0.06 255 / .85)";

/** The part of the flag that lies on one square. The flag keeps its proportions and covers the whole piece. */
function flagPart(flag: string, { w, h, r, c }: { w: number; h: number; r: number; c: number }): CSSProperties {
  const ratio = (ratios as Record<string, number>)[flag] ?? 1.5;
  const width = Math.max(w, h * ratio), height = width / ratio;
  // A background position in percent is relative to what sticks out of the square.
  const shift = (size: number, box: number, index: number) => (size > 1.001 ? ((index + (size - box) / 2) / (size - 1)) * 100 : 50);
  return {
    backgroundImage: `url(/flags-true/${flag}.svg)`,
    backgroundSize: `${width * 100}% ${height * 100}%`,
    backgroundPosition: `${shift(width, w, c)}% ${shift(height, h, r)}%`,
    backgroundRepeat: "no-repeat",
  };
}

/**
 * One square of a country. Squares of the same country join up, so the piece
 * reads as one land with a border around it.
 */
export function landStyle(cca3: string, flag: string | null, coast: Coast, at: { w: number; h: number; r: number; c: number }): CSSProperties {
  const round = (a: boolean, b: boolean) => (a && b ? "26%" : "0");
  return {
    // Half a pixel of overlap hides seams between squares of one country.
    inset: `0 ${coast.r ? 0 : -0.5}px ${coast.b ? 0 : -0.5}px 0`,
    borderRadius: `${round(coast.t, coast.l)} ${round(coast.t, coast.r)} ${round(coast.b, coast.r)} ${round(coast.b, coast.l)}`,
    boxShadow: [
      coast.t && `inset 0 1.5px 0 ${BORDER}`, coast.b && `inset 0 -1.5px 0 ${BORDER}`,
      coast.l && `inset 1.5px 0 0 ${BORDER}`, coast.r && `inset -1.5px 0 0 ${BORDER}`,
      coast.t && "inset 0 4px 0 oklch(1 0 0 / .4)", coast.b && "inset 0 -5px 0 oklch(0.25 0.06 255 / .22)",
      "inset 0 0 0 1px transparent",
    ].filter(Boolean).join(", "),
    ...(flag ? flagPart(flag, at) : { backgroundColor: landTint(cca3) }),
  };
}

/**
 * A piece drawn from its squares. The size comes from the CSS variable --cell
 * on an ancestor. With `fit`, the layout box also includes the outline
 * (islands may reach past the squares) and shrinks so the longer side spans
 * at most `fit` cells.
 */
export function PieceBlocks({ shape, flag, showOutline = true, fit, bad = false, className }: {
  shape: PieceShape;
  /** Flag to fill the country with; null while its name is unknown. */
  flag: string | null;
  showOutline?: boolean;
  fit?: number;
  /** Shown where the piece does not fit. */
  bad?: boolean;
  className?: string;
}) {
  const [minX, minY, maxX, maxY] = shape.box;
  const pad = 2;
  const u = OUTLINE_UNITS;
  // Include the outline in the layout box only when it is drawn.
  const withOutline = Boolean(fit) && showOutline;
  const x0 = withOutline ? Math.min(0, minX - pad) : 0;
  const y0 = withOutline ? Math.min(0, minY - pad) : 0;
  const x1 = withOutline ? Math.max(shape.w * u, maxX + pad) : shape.w * u;
  const y1 = withOutline ? Math.max(shape.h * u, maxY + pad) : shape.h * u;
  const scale = fit ? Math.min(1, (fit * u) / Math.max(x1 - x0, y1 - y0)) : 1;
  const size = (units: number) => `calc(${(units / u).toFixed(3)} * var(--pc))`;
  const taken = new Set(shape.cells.map(([r, c]) => r * 100 + c));
  return (
    <div aria-hidden className={cn("relative shrink-0", className)} style={{ "--pc": `calc(var(--cell) * ${scale.toFixed(3)})`, width: size(x1 - x0), height: size(y1 - y0) } as CSSProperties}>
      <div data-blocks className="absolute" style={{ left: size(-x0), top: size(-y0), width: size(shape.w * u), height: size(shape.h * u) }}>
        {shape.cells.map(([r, c]) => (
          <span key={`${r}-${c}`} className="absolute" style={{ left: size(c * u), top: size(r * u), width: "var(--pc)", height: "var(--pc)" }}>
            <span
              className="absolute"
              style={bad
                ? { inset: 1, borderRadius: "18%", background: "repeating-linear-gradient(135deg, oklch(0.55 0.2 25 / .9) 0 3px, oklch(0.55 0.2 25 / .35) 3px 8px)", boxShadow: "inset 0 0 0 2px oklch(0.62 0.21 25)" }
                : landStyle(shape.cca3, flag, { t: !taken.has((r - 1) * 100 + c), b: !taken.has((r + 1) * 100 + c), l: !taken.has(r * 100 + c - 1), r: !taken.has(r * 100 + c + 1) }, { w: shape.w, h: shape.h, r, c })}
            />
          </span>
        ))}
        {showOutline && !bad && (
          <svg
            className="pointer-events-none absolute overflow-visible"
            style={{ left: size(minX - pad), top: size(minY - pad), width: size(maxX - minX + 2 * pad), height: size(maxY - minY + 2 * pad) }}
            viewBox={`${minX - pad} ${minY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}`}
            preserveAspectRatio="none"
          >
            <path d={shape.outline} className="fill-none stroke-white/80" strokeWidth={3.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <path d={shape.outline} className="fill-white/10 stroke-slate-900" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>
    </div>
  );
}

/** The country's outline on its own, north up. */
export function CountryOutline({ shape, className }: { shape: PieceShape; className?: string }) {
  const [minX, minY, maxX, maxY] = shape.box;
  const pad = 2;
  return (
    <svg aria-hidden className={className} viewBox={`${minX - pad} ${minY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}`}>
      <path d={shape.outline} className="fill-primary/15 stroke-primary" strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
