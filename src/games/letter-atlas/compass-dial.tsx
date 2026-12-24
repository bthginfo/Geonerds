"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { GeoClue } from "./generator";

const RING = 2 * Math.PI * 46;

/** Adds up the turns, so that the needle always takes the short way round instead of passing north. */
const needleAngle = (clues: readonly GeoClue[]) => clues.reduce((angle, clue) => angle + ((((clue.bearing - angle) % 360) + 540) % 360) - 180, 0);

/**
 * The compass of the last guess. The needle points towards the answer, the ring
 * around it closes the nearer the guess was.
 */
export function CompassDial({ clues, locale, className }: { clues: readonly GeoClue[]; locale: Locale; className?: string }) {
  const reduced = useReducedMotion();
  const clue = clues.at(-1);
  const here = clue?.km === 0;
  const angle = needleAngle(clues.filter((entry) => entry.compass));
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={cn("shrink-0", className)}>
      <circle cx="50" cy="50" r="49" className="fill-card" />
      <circle cx="50" cy="50" r="46" fill="none" strokeWidth="4" className="stroke-muted" />
      <motion.circle
        cx="50" cy="50" r="46" fill="none" strokeWidth="4" strokeLinecap="round" transform="rotate(-90 50 50)" className={here ? "stroke-success" : "stroke-primary"}
        strokeDasharray={RING} initial={false} animate={{ strokeDashoffset: RING * (1 - (clue ? clue.proximity / 100 : 0)), opacity: clue ? 1 : 0 }}
        transition={{ duration: reduced ? 0 : 0.7, ease: "easeOut" }}
      />
      {Array.from({ length: 24 }, (_, index) => index * 15).filter((step) => step % 90 !== 0).map((step) => (
        <line key={step} x1="50" y1="11" x2="50" y2={step % 45 === 0 ? 17 : 14} transform={`rotate(${step} 50 50)`} strokeWidth={step % 45 === 0 ? 1.6 : 1} className="stroke-muted-foreground/50" />
      ))}
      <g className="fill-muted-foreground font-display text-[13px] font-bold" textAnchor="middle">
        <text x="50" y="20.5" className="fill-foreground">N</text>
        <text x="50" y="88.5">S</text>
        <text x="84" y="54.6">{locale === "de" ? "O" : "E"}</text>
        <text x="16" y="54.6">W</text>
      </g>
      {here ? (
        <g className="fill-none stroke-success" strokeWidth="4">
          <circle cx="50" cy="50" r="14" />
          <circle cx="50" cy="50" r="3" className="fill-success" />
        </g>
      ) : (
        <motion.g
          initial={false} animate={{ rotate: angle }} style={{ transformOrigin: "50px 50px", transformBox: "view-box" }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 55, damping: 9, mass: 1.1 }}
        >
          <path d="M50 24 L57 50 L43 50 Z" className={clue ? "fill-primary" : "fill-muted-foreground/45"} />
          <path d="M50 76 L57 50 L43 50 Z" className="fill-muted-foreground/30" />
          <circle cx="50" cy="50" r="3.4" className="fill-card stroke-muted-foreground/70" strokeWidth="1.4" />
        </motion.g>
      )}
    </svg>
  );
}
