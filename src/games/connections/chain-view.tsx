"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check, Coins, Fence, Languages, MapPinned, X, type LucideIcon } from "lucide-react";
import type { Country } from "@/lib/types";
import { BoxFlag } from "@/games/jigsaw/box-flag";
import { useSize } from "@/games/jigsaw/region-map";
import { cn } from "@/lib/utils";
import type { ConnectionRelation } from "./generator";
import { chainLayout } from "./layout";

export const RELATION_ICON: Record<ConnectionRelation, LucideIcon> = { border: Fence, language: Languages, currency: Coins, subregion: MapPinned };

export interface ChainStation {
  /** Null while the player still has to find it. */
  country: Country | null;
  name: string;
  state: "known" | "now" | "later" | "lost";
}
export interface ChainStep { relation: ConnectionRelation; state: "done" | "now" | "later" | "lost" }

/** The whole chain at a glance: known stations, the one that is looked for, and which kinds of links are still to come. */
export function ChainView({ stations, links, trying, label }: { stations: readonly ChainStation[]; links: readonly ChainStep[]; /** A wrong option, held into the gap for a moment. */ trying: Country | null; label: string }) {
  const still = useReducedMotion();
  const [frame, size] = useSize<HTMLDivElement>();
  const layout = size && size.width > 80 && size.height > 80 ? chainLayout(stations.length, size.width, size.height) : null;
  return (
    <div ref={frame} className="relative" style={{ width: "100cqw", height: "100cqh" }} role="img" aria-label={label}>
      {layout && size && (
        <svg width={size.width} height={size.height} className="absolute inset-0" aria-hidden>
          {links.map((link, index) => {
            const { d } = layout.links[index];
            return (
              <g key={index} fill="none" strokeLinecap="round">
                <path d={d} className="stroke-border" strokeWidth={link.state === "later" ? 4 : 6} strokeDasharray={link.state === "later" ? "0.1 10" : undefined} />
                {link.state === "done" && <motion.path d={d} className="stroke-primary" strokeWidth={6} initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease: "easeOut" }} />}
                {link.state === "now" && <motion.path d={d} className="stroke-primary" strokeWidth={4} strokeDasharray="2 12" animate={still ? undefined : { strokeDashoffset: [0, -28] }} transition={{ duration: 1.1, ease: "linear", repeat: Infinity }} />}
                {link.state === "lost" && <path d={d} className="stroke-danger" strokeWidth={4} strokeDasharray="8 9" />}
              </g>
            );
          })}
        </svg>
      )}
      {layout?.links.map(({ at }, index) => {
        const { relation, state } = links[index], Icon = RELATION_ICON[relation], big = state === "now";
        return (
          <span key={`link-${index}`} aria-hidden style={{ left: at.x, top: at.y }} className="absolute -translate-x-1/2 -translate-y-1/2">
            {big && !still && <motion.span className="absolute inset-0 rounded-full bg-primary" animate={{ scale: [1, 1.9], opacity: [0.45, 0] }} transition={{ duration: 1.5, ease: "easeOut", repeat: Infinity }} />}
            <span className={cn("relative grid place-items-center rounded-full border-2 border-background shadow-sm", big ? "h-10 w-10" : "h-7.5 w-7.5", state === "later" ? "bg-muted text-muted-foreground" : state === "lost" ? "bg-danger text-white dark:text-red-950" : "bg-primary text-primary-foreground")}>
              {state === "lost" ? <X className="h-4 w-4" strokeWidth={3} /> : <Icon className={big ? "h-5 w-5" : "h-4 w-4"} />}
            </span>
          </span>
        );
      })}
      {layout?.points.map(({ x, y }, index) => {
        const { country, name, state } = stations[index], { width, height } = layout.flag;
        const guess = state === "now" ? trying : null;
        return (
          <div key={`station-${index}`} style={{ left: x, top: y - height / 2, width: layout.cell.width - 6 }} className="absolute flex -translate-x-1/2 flex-col items-center">
            {country || guess ? (
              <motion.div key={country ? "known" : guess!.cca3} initial={still || index === 0 ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 460, damping: 22, delay: country && !still && state === "known" ? 0.12 : 0 }} className="relative">
                <span className={cn("relative grid place-items-center overflow-hidden rounded-xl border-[3px] bg-card shadow-[0_8px_20px_-10px_oklch(0.2_0.03_255/.6)]", guess ? "animate-shake border-danger" : state === "lost" ? "border-amber-500" : "border-card")} style={{ width: width + 6, height: height + 6 }}>
                  <BoxFlag code={(country ?? guess)!.flag} width={width} height={height} />
                </span>
                {index > 0 && country && state === "known" && <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border-2 border-background bg-success text-white dark:text-emerald-950"><Check className="h-3 w-3" strokeWidth={4} aria-hidden /></span>}
              </motion.div>
            ) : (
              <span className={cn("grid place-items-center rounded-xl border-[3px] border-dashed font-display text-2xl font-bold", state === "now" ? "border-primary bg-primary/10 text-primary" : "border-border bg-card/50")} style={{ width: width + 6, height: height + 6 }}>{state === "now" && "?"}</span>
            )}
            {country && <span className="mt-1 line-clamp-2 max-w-full hyphens-auto break-words text-center text-xs font-bold leading-[1.1] lg:text-sm">{name}</span>}
          </div>
        );
      })}
    </div>
  );
}
