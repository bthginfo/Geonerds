"use client";

import { useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { Compass } from "@/components/map/compass";
import { FlagImage } from "@/components/flag-image";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { FlagShape, RegionGround, useSize, useWorld } from "@/games/jigsaw/region-map";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { boardNeighbors, type MinesweeperBoard } from "./generator";
import { boardView, nodeTowards, placeNodes, type NodeLabel } from "./layout";

export type NodeState = "covered" | "marked" | "safe" | "hit" | "mine";

const HOLD_MS = 380;
const LAND: Record<NodeState, string> = {
  covered: "color-mix(in oklch, var(--primary) 30%, var(--map-land))",
  marked: "color-mix(in oklch, oklch(0.82 0.16 82) 72%, var(--map-land))",
  safe: "color-mix(in oklch, var(--success) 20%, var(--map-land))",
  hit: "color-mix(in oklch, var(--danger) 62%, var(--map-land))",
  mine: "color-mix(in oklch, oklch(0.82 0.16 82) 72%, var(--map-land))",
};

/** Names in at most two lines that fit below a coin. */
const SHORT: Record<string, [string, string]> = {
  ARE: ["V. A. Emirate", "UAE"], CAF: ["Zentralafr. Rep.", "Central Afr. Rep."], BIH: ["Bosnien-Herzegow.", "Bosnia-Herzeg."], GBR: ["Großbritannien", "UK"], USA: ["USA", "USA"], COD: ["DR Kongo", "DR Congo"], DOM: ["Dom. Republik", "Dominican Rep."],
};

/** The real map of the board. Every country carries a coin: its flag while it is covered, its number once it is safe. */
export function MineMap({ board, stateOf, over, values, label, onReveal, onMark, onPick, picked }: {
  board: MinesweeperBoard;
  stateOf: (code: string) => NodeState;
  over: boolean;
  /** Shown below the names once the game is over. */
  values: ReadonlyMap<string, string> | null;
  label: (code: string) => string;
  onReveal: (code: string) => void;
  onMark: (code: string) => void;
  /** The coin whose neighbours are lit up. */
  onPick: (code: string | null) => void;
  picked: string | null;
}) {
  const { locale } = useT();
  const de = locale === "de";
  const still = useReducedMotion();
  const { world, failed } = useWorld();
  const [frame, size] = useSize<HTMLDivElement>();
  const nodesRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState(board.codes[0]);
  const hold = useRef<{ x: number; y: number; timer: number; done: boolean } | null>(null);
  const skipClick = useRef(false);

  const wide = (size?.width ?? 0) > 560, coin = wide ? 54 : 44, font = wide ? 13 : 11.5;
  const names = useMemo(() => new Map(board.codes.map((code) => [code, SHORT[code]?.[de ? 0 : 1] ?? countryName(getCountryByCca3(code)!, locale)])), [board, de, locale]);
  const labels = useMemo(() => new Map(board.codes.map((code): [string, NodeLabel] => {
    const width = (names.get(code)?.length ?? 0) * font * 0.58 + 6;
    return [code, { width, height: font * 1.15 + 3 }];
  })), [board, names, font]);
  const view = useMemo(() => (world && size ? boardView(world, board.codes, size, { top: 30, right: 34, bottom: wide ? 44 : 40, left: 34 }) : null), [world, size, board, wide]);
  const nodes = useMemo(() => (view ? placeNodes(view, board.codes, coin, labels) : []), [view, board, coin, labels]);
  const byCode = useMemo(() => new Map(nodes.map((node) => [node.code, node])), [nodes]);
  const own = useMemo(() => new Set(board.codes.map((code) => String(getCountryByCca3(code)?.ccn3))), [board]);
  const lit = useMemo(() => new Set(picked ? boardNeighbors(board, picked) : []), [board, picked]);
  const shapeOf = (code: string) => view?.byId.get(String(getCountryByCca3(code)?.ccn3));

  function release() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }

  return (
    <div ref={frame} className="absolute inset-0">
      {!view && !failed && <div role="status" className="grid h-full place-items-center text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" aria-label={de ? "Karte lädt" : "Loading map"} /></div>}
      {view && (
        <svg width={view.width} height={view.height} className="prompt-in pointer-events-none absolute inset-0 block" aria-hidden>
          <RegionGround view={view} skip={own} />
          {board.codes.map((code) => {
            const shape = shapeOf(code), state = stateOf(code);
            if (!shape) return null;
            if (over && (state === "mine" || state === "hit")) return <motion.g key={code} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}><FlagShape shape={shape} flag={getCountryByCca3(code)!.flag} view={view} /></motion.g>;
            return <path key={code} d={shape.d} style={{ fill: LAND[state], transition: "fill .25s" }} className="stroke-card" strokeWidth={1.6} strokeLinejoin="round" />;
          })}
          {board.edges.map(([a, b]) => {
            const from = byCode.get(a), to = byCode.get(b);
            if (!from || !to) return null;
            const on = picked === a || picked === b;
            return <line key={`${a}-${b}`} x1={from.at[0]} y1={from.at[1]} x2={to.at[0]} y2={to.at[1]} className={on ? "stroke-primary" : "stroke-slate-700/45 dark:stroke-slate-200/40"} strokeWidth={on ? 4 : 1.6} strokeLinecap="round" />;
          })}
          {nodes.filter((node) => node.away).map((node) => (
            <g key={node.code} className="stroke-slate-700 dark:stroke-slate-200"><line x1={node.home[0]} y1={node.home[1]} x2={node.at[0]} y2={node.at[1]} strokeWidth={1.4} strokeDasharray="2 3" /><circle cx={node.home[0]} cy={node.home[1]} r={3} className="fill-slate-700 dark:fill-slate-200" /></g>
          ))}
        </svg>
      )}
      <Compass />
      <div
        ref={nodesRef} role="group" aria-label={de ? "Karte mit den Ländern des Bretts. Pfeiltasten wandern, Enter deckt auf, M markiert." : "Map with the countries of the board. Arrow keys move, Enter reveals, M marks."}
        onKeyDown={(event) => {
          const code = (event.target as HTMLElement).dataset.code;
          if (!code || event.ctrlKey || event.metaKey || event.altKey) return;
          if (event.key.toLowerCase() === "m") { event.preventDefault(); onMark(code); return; }
          const next = nodeTowards(nodes, code, event.key);
          if (!event.key.startsWith("Arrow")) return;
          event.preventDefault();
          if (next) { setFocus(next); nodesRef.current?.querySelector<HTMLElement>(`[data-code="${next}"]`)?.focus({ preventScroll: true }); }
        }}
      >
        {nodes.map(({ code, at }) => {
          const country = getCountryByCca3(code)!, state = stateOf(code), number = board.clues[code], open = state === "safe";
          const dim = !!picked && picked !== code && !lit.has(code);
          return (
            <button
              key={code} type="button" data-code={code} tabIndex={code === focus ? 0 : -1} aria-label={label(code)} aria-disabled={over || undefined}
              style={{ left: at[0], top: at[1], width: coin, height: coin }}
              className={cn("group absolute z-10 -ml-[22px] -mt-[22px] touch-manipulation select-none rounded-full outline-none [-webkit-touch-callout:none] lg:-ml-[27px] lg:-mt-[27px]", over && (state === "mine" || state === "hit") && "z-20", dim && "opacity-55")}
              onFocus={() => { setFocus(code); if (open) onPick(code); }}
              onBlur={() => onPick(null)}
              onPointerEnter={(event) => { if (event.pointerType === "mouse" && open) onPick(code); }}
              onPointerLeave={(event) => { release(); if (event.pointerType === "mouse") onPick(null); }}
              onPointerDown={(event) => {
                // The click after a long press is lost when the coin was redrawn meanwhile.
                skipClick.current = false;
                release();
                if (event.button !== 0 || over) return;
                const press = { x: event.clientX, y: event.clientY, done: false, timer: window.setTimeout(() => { press.done = true; skipClick.current = true; onMark(code); }, HOLD_MS) };
                hold.current = press;
              }}
              onPointerMove={(event) => { const { current: press } = hold; if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) release(); }}
              onPointerUp={release}
              onPointerCancel={release}
              onContextMenu={(event) => { event.preventDefault(); if (skipClick.current || hold.current?.done) return; release(); onMark(code); }}
              onClick={() => { if (skipClick.current) { skipClick.current = false; return; } onReveal(code); }}
            >
              <span key={state} className={cn("tile-pop relative grid h-full w-full place-items-center rounded-full border-[3px] shadow-[0_2px_7px_oklch(0.2_0.03_255/.45)] transition-[border-color,transform] group-enabled:group-active:scale-90 group-focus-visible:ring-4 group-focus-visible:ring-ring",
                open ? "border-success bg-card" : state === "covered" ? "border-white bg-card group-hover:border-primary dark:border-slate-300" : state === "hit" ? "border-danger bg-card" : "border-amber-500 bg-card",
                lit.has(code) && "border-primary ring-4 ring-primary/40")}
              >
                <span className={cn("absolute inset-0 overflow-hidden rounded-full", open && "opacity-[.16]")}><FlagImage code={country.flag} rounded={false} className="h-full w-full object-cover" /></span>
                {open && <span className={cn("relative font-display text-[25px] font-bold leading-none lg:text-3xl", number ? "text-foreground" : "text-muted-foreground")}>{number}</span>}
                {(state === "marked" || state === "mine") && <MarkBadge />}
                {state === "hit" && <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-card bg-danger text-white dark:text-red-950"><X className="h-3.5 w-3.5" strokeWidth={3.4} aria-hidden /></span>}
              </span>
              <span aria-hidden style={{ fontSize: font }} className={cn("pointer-events-none absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap text-center font-bold leading-[1.15] text-foreground", over && (state === "mine" || state === "hit") ? "z-10 rounded-lg bg-card px-1.5 py-0.5 shadow-md" : "[text-shadow:0_0_3px_var(--map-land),0_0_3px_var(--map-land),0_0_2px_var(--map-land),0_1px_2px_var(--map-land)]")}>
                {names.get(code)}{values && (state === "mine" || state === "hit" || wide) && <span className="block font-semibold tabular-nums text-foreground/80">{values.get(code)}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MarkBadge() {
  return (
    <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border-2 border-card bg-amber-400 text-amber-950">
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden><path d="M4 14V2.5M4 3h8.2L10 6l2.2 3H4" fill="currentColor" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" strokeLinecap="round" /></svg>
    </span>
  );
}
