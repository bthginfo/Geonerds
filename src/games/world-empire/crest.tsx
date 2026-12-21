import { cn } from "@/lib/utils";
import type { RivalId } from "./engine";
import { PLAYER_COLOR, RIVAL_LOOK } from "./palette";

/* Heraldic marks, 24 x 24. The same outlines are drawn on the canvas and in the interface. */

export const SHIELD = "M12 1.5 21 4.2v7.3c0 5.4-3.7 9.2-9 11-5.300-1.800-9-5.600-9-11V4.200Z";
export type CrestId = RivalId | "player";
export const SYMBOLS: Record<CrestId, string> = {
  player: "M12 5.400 13.800 9.500 18.200 9.900 14.900 12.800 15.900 17.200 12 14.900 8.100 17.200 9.100 12.800 5.800 9.900 10.200 9.500Z",
  compass: "M12 4.800 13.700 10 19 11.700 13.700 13.400 12 18.600 10.300 13.400 5 11.700 10.300 10Z",
  ember: "M12.300 4.800c.5 2.600 4 4 4 7.900a4.400 4.400 0 0 1-8.700 0c0-1.700.9-2.800 1.700-3.700.3 1 .8 1.500 1.500 1.700-.3-2.300.3-4.400 1.500-5.900Z",
  dusk: "M14.700 5.600a6.500 6.500 0 1 0 2.600 10.200 5.600 5.600 0 0 1-2.600-10.200Z",
  moss: "M17 5.500c-6 .2-10 2.800-9.800 7.300.1 1.300.5 2.200 1.100 2.900L6.900 17.700l1.400 1.100 1.600-2.100c4.700 1.200 7.500-3.500 7.100-11.200Z",
  quill: "M17.300 5c-5.500.6-9.300 4.300-9.600 9.500l-1.200 3.700 1.500.5 1-2.700c4.600-.3 7.700-3.800 8.300-11Z",
};

export function Crest({ id, className }: { id: CrestId; className?: string }) {
  const look = id === "player" ? PLAYER_COLOR : RIVAL_LOOK[id];
  return (
    <span aria-hidden className={cn("inline-block h-6 w-6 shrink-0", className)} style={{ "--crest": look.light, "--crest-dark": look.dark } as React.CSSProperties}>
      <svg viewBox="0 0 24 24" className="h-full w-full">
        <path d={SHIELD} strokeWidth="1.4" className="fill-[var(--crest)] stroke-black/50 dark:fill-[var(--crest-dark)] dark:stroke-white/70" />
        <path d={SYMBOLS[id]} className="fill-white dark:fill-slate-950" />
      </svg>
    </span>
  );
}
