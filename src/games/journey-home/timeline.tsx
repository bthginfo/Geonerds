"use client";

import { useEffect, useRef } from "react";
import { Clock, Moon } from "lucide-react";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clockTime, DINNER, runningClock } from "./clock";
import { Lantern } from "./lantern";
import styles from "./scene.module.css";
import { TEXTS } from "./texts";

export interface TimelineHandle { /** Half hours since departure; called on every frame of a ride. */ show(used: number): void }

/** New Year's Eve or how long before it; New Year itself for a train that is very late. */
function dayName(x: (typeof TEXTS)[Locale], halvesLeft: number): string {
  const { daysBefore } = clockTime(halvesLeft);
  return daysBefore > 0 ? x.eve(daysBefore) : daysBefore < 0 ? x.newYear : x.today;
}

/** The way to dinner: a golden dash for every half hour that is left, dark ones for those that have passed. */
export function Timeline({ budget, used, plan, locale, handle }: {
  budget: number;
  /** Half hours used while standing; the handle moves the clock in between. */
  used: number;
  /** How long the ride would take that the player has in mind. */
  plan: number;
  locale: Locale;
  handle: React.RefObject<TimelineHandle | null>;
}) {
  const x = TEXTS[locale], track = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null), day = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const write = (element: HTMLElement | null, text: string) => { if (element && element.textContent !== text) element.textContent = text; };
    handle.current = {
      show(now) {
        track.current?.style.setProperty("--used", String(Math.min(1, now / budget)));
        write(clock.current, runningClock(budget - now));
        write(day.current, dayName(x, budget - now));
      },
    };
    handle.current.show(used);
    return () => { handle.current = null; };
    // A new `used` is shown by the conductor itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budget, handle, x]);

  const left = budget - used, late = left < 0, midnights = [0, 1, 2].map((day) => (budget - DINNER * 2 - day * 48) / budget).filter((at) => at > 0.03), tooLate = plan > 0 && plan > left;
  return (
    <div role="timer" aria-label={x.clock(runningClock(left), left)} className={styles.timeline}>
      <div aria-hidden className={styles.clock}>
        <span ref={clock} className="block font-display text-2xl font-bold leading-none tabular-nums" />
        <span ref={day} className={cn("mt-0.5 whitespace-nowrap text-xs leading-none text-muted-foreground", late ? "hidden" : "block")} />
        {/* Without a width of its own, so that the column stays as it is. */}
        {late && <span className="mt-0.5 flex w-0 items-center gap-1 whitespace-nowrap text-xs font-semibold leading-none text-danger"><Clock className="h-3 w-3 shrink-0" strokeWidth={2.6} />{x.late(-left)}</span>}
        {/* Unseen, they keep the column as wide as its longest label: nothing moves at midnight. */}
        {[...new Set([dayName(x, budget), x.today])].map((label) => <span key={label} className="invisible block h-0 whitespace-nowrap text-xs">{label}</span>)}
      </div>
      <div ref={track} aria-hidden className={styles.track}>
        <svg className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none" viewBox={`0 0 ${budget} 28`}>
          <path d={`M0 14H${budget}`} stroke="#7a2a1d" strokeWidth="10" strokeDasharray="0.7 0.3" strokeDashoffset="-0.15" />
        </svg>
        <div className="absolute inset-0 [clip-path:inset(0_0_0_calc(var(--used)*100%))]">
          <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox={`0 0 ${budget} 28`}><path d={`M0 14H${budget}`} stroke="#eabb55" strokeWidth="10" strokeDasharray="0.7 0.3" strokeDashoffset="-0.15" /></svg>
          {plan > 0 && !late && <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox={`0 0 ${budget} 28`}><path d={`M${used} 14H${Math.min(budget, used + plan)}`} stroke="#fffaf0" strokeWidth="18" strokeDasharray="0.7 0.3" strokeDashoffset="-0.15" /></svg>}
        </div>
        {midnights.map((at) => <Moon key={at} className="absolute -top-0.5 h-3 w-3 -translate-x-1/2 fill-current text-[#f3e6c9]" style={{ left: `${at * 100}%` }} />)}
        <span className="absolute inset-0 [transform:translateX(calc(var(--used)*100%))]"><span className="absolute left-0 top-1/2 h-[22px] w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_2px_#2d0a0d]" /></span>
      </div>
      <div aria-hidden className={cn("flex shrink-0 items-center gap-1", tooLate && "text-danger")}>
        <svg viewBox="0 0 24 30" className="h-8 w-[26px]"><Lantern lit /></svg>
        <span className="font-display text-base font-bold tabular-nums">{DINNER}:00</span>
      </div>
    </div>
  );
}
