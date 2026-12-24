"use client";

import type { CSSProperties } from "react";
import { motion } from "framer-motion";
import { Waves } from "lucide-react";
import { BOARD_SIZE, orientedShape, type BlastState } from "./engine";
import { landStyle } from "./piece-art";

export interface Anchor { row: number; col: number }
/** A cleared line or square, drawn once as a wave. */
export interface Wash { key: number; cells: { index: number; id: number }[]; rows: number[]; cols: number[]; tide: Anchor | null }

const STEP = 100 / BOARD_SIZE;
const at = (cells: number) => `${cells * STEP}%`;

const SEA: CSSProperties = {
  backgroundImage: "linear-gradient(to right, oklch(1 0 0 / .16) 1px, transparent 1px), linear-gradient(to bottom, oklch(1 0 0 / .16) 1px, transparent 1px), radial-gradient(120% 110% at 28% 18%, oklch(0.63 0.1 228), oklch(0.47 0.105 246))",
  backgroundSize: `${STEP}% ${STEP}%, ${STEP}% ${STEP}%, 100% 100%`,
};

/** The scale bar around a sea chart: one step per square. */
function Neatline() {
  const bar = (angle: number) => ({ background: `repeating-linear-gradient(${angle}deg, oklch(0.28 0.05 250) 0 ${STEP}%, oklch(0.97 0.012 95) 0 ${2 * STEP}%)` });
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className="absolute inset-x-2 top-0.5 h-1" style={bar(90)} />
      <span className="absolute inset-x-2 bottom-0.5 h-1" style={bar(90)} />
      <span className="absolute inset-y-2 left-0.5 w-1" style={bar(180)} />
      <span className="absolute inset-y-2 right-0.5 w-1" style={bar(180)} />
    </span>
  );
}

/** Depth lines and a compass rose, quiet enough to stay behind the game. */
function ChartLines() {
  return (
    <svg aria-hidden viewBox="0 0 900 900" className="pointer-events-none absolute inset-0 h-full w-full fill-none stroke-white" strokeWidth="2.5">
      <g opacity=".17">
        <path d="M-20 210C120 150 190 260 330 212S560 60 690 118s120 170 240 150" />
        <path d="M-20 290c130-40 210 70 350 20S590 150 680 205s110 160 240 150" />
        <path d="M-20 700c90-60 190-20 290 34s210 40 300-30 190-60 350-10" />
        <path d="M-20 780c110-50 200-10 300 40s200 30 290-40 200-50 340-10" />
      </g>
      <g opacity=".22" transform="translate(450 450)">
        <circle r="118" /><circle r="92" />
        {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M0 -92V${i % 4 ? -104 : -118}`} transform={`rotate(${i * 22.5})`} />)}
        {[0, 90, 180, 270].map((turn) => <path key={turn} d="M0 -84L15 -15L0 0Z" transform={`rotate(${turn})`} fill="white" stroke="none" />)}
        {[0, 90, 180, 270].map((turn) => <path key={turn} d="M0 -84L-15 -15L0 0Z" transform={`rotate(${turn})`} />)}
      </g>
    </svg>
  );
}

function landAt(game: BlastState, board: readonly number[], id: number, index: number): CSSProperties | null {
  const placement = game.placements[id];
  if (!placement) return null;
  const shape = orientedShape(placement.cca3, placement.rotation);
  const row = Math.floor(index / BOARD_SIZE), col = index % BOARD_SIZE;
  return landStyle(
    placement.cca3,
    placement.named ? placement.flag : null,
    { t: row === 0 || board[index - BOARD_SIZE] !== id, b: row === BOARD_SIZE - 1 || board[index + BOARD_SIZE] !== id, l: col === 0 || board[index - 1] !== id, r: col === BOARD_SIZE - 1 || board[index + 1] !== id },
    { w: shape.w, h: shape.h, r: row - placement.row, c: col - placement.col },
  );
}

const cellBox = (index: number): CSSProperties => ({ left: at(index % BOARD_SIZE), top: at(Math.floor(index / BOARD_SIZE)), width: `${STEP}%`, height: `${STEP}%` });

/** The sea with the countries placed on it. Everything that reacts to the pointer is passed as children. */
export function SeaBoard({ game, washing, clearing, gridRef, children }: {
  game: BlastState;
  washing: Wash | null;
  /** Squares that the piece in hand would clear here. */
  clearing: ReadonlySet<number>;
  gridRef: React.Ref<HTMLDivElement>;
  children?: React.ReactNode;
}) {
  return (
    <>
      <Neatline />
      <div ref={gridRef} className="relative aspect-square overflow-hidden rounded-[3px] [--cell:calc(100cqw/9)] [container-type:inline-size]" style={SEA}>
        <ChartLines />
        {game.board.map((id, index) => id ? (
          <span key={index} aria-hidden className="absolute" style={cellBox(index)}><span className="absolute" style={landAt(game, game.board, id, index) ?? undefined} /></span>
        ) : null)}
        {[...clearing].map((index) => <span key={index} aria-hidden className="absolute bg-white/45 shadow-[inset_0_0_0_1.5px_white]" style={cellBox(index)} />)}
        {washing && <WashAway key={washing.key} wash={washing} game={game} />}
        {children}
      </div>
    </>
  );
}

/** The sea takes full lines back: the land sinks while foam runs along the line. */
function WashAway({ wash, game }: { wash: Wash; game: BlastState }) {
  const before = game.board.slice();
  for (const { index, id } of wash.cells) before[index] = id;
  const foam = "transparent, oklch(1 0 0 / .95) 45%, oklch(0.9 0.06 220 / .8) 70%, transparent";
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {wash.cells.map(({ index, id }) => {
        const row = Math.floor(index / BOARD_SIZE), col = index % BOARD_SIZE;
        const delay = wash.tide ? Math.hypot(row - wash.tide.row - 1, col - wash.tide.col - 1) * 0.07 : Math.min(wash.rows.includes(row) ? col : 9, wash.cols.includes(col) ? row : 9) * 0.035;
        return (
          <motion.span key={index} className="absolute" style={cellBox(index)} initial={{ opacity: 1, scale: 1, y: 0 }} animate={{ opacity: [1, 1, 0], scale: [1, 1.05, 0.72], y: [0, -2, 5] }} transition={{ duration: 0.42, delay, ease: "easeIn" }}>
            <span className="absolute" style={landAt(game, before, id, index) ?? undefined} />
          </motion.span>
        );
      })}
      {wash.rows.map((row) => <motion.span key={`r${row}`} className="absolute w-[34%]" style={{ top: at(row), height: `${STEP}%`, background: `linear-gradient(90deg, ${foam})` }} initial={{ left: "-34%" }} animate={{ left: "100%" }} transition={{ duration: 0.55, ease: "easeInOut" }} />)}
      {wash.cols.map((col) => <motion.span key={`c${col}`} className="absolute h-[34%]" style={{ left: at(col), width: `${STEP}%`, background: `linear-gradient(180deg, ${foam})` }} initial={{ top: "-34%" }} animate={{ top: "100%" }} transition={{ duration: 0.55, ease: "easeInOut" }} />)}
      {wash.tide && <motion.span className="absolute rounded-full border-[6px] border-white" style={{ left: at(wash.tide.col), top: at(wash.tide.row), width: at(3), height: at(3) }} initial={{ scale: 0.1, opacity: 1 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ duration: 0.65, ease: "easeOut" }} />}
    </span>
  );
}

/** Three by three squares of water, shown where the tide will come in. */
export function TideGhost({ anchor }: { anchor: Anchor }) {
  return (
    <span aria-hidden className="pointer-events-none absolute grid place-items-center rounded-xl bg-sky-300/55 text-white shadow-[inset_0_0_0_3px_white]" style={{ left: at(anchor.col), top: at(anchor.row), width: at(3), height: at(3) }}>
      <Waves className="h-1/2 w-1/2 drop-shadow-[0_1px_3px_oklch(0.2_0.06_250/.8)]" strokeWidth={2.4} />
    </span>
  );
}
