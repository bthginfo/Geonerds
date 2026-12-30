"use client";

import { Check, Clock } from "lucide-react";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clockTime, showClock } from "./clock";
import styles from "./scene.module.css";
import { Bust } from "./figures";
import { stationOf, type StationId } from "./network";
import { TEXTS } from "./texts";
import type { Trip } from "./trip";

/** Everybody on board with the city they want to go to, and when those got home who are there already. */
export function Passengers({ trip, looks, selected, locale, onPick, disabled }: { trip: Trip; looks: readonly number[]; selected: StationId | null; locale: Locale; onPick: (id: StationId) => void; disabled: boolean }) {
  const x = TEXTS[locale], { homes, budget } = trip.journey;
  return (
    <ul aria-label={x.passengers} className={styles.seats}>
      {homes.map((id, i) => {
        const name = stationOf(id).name[locale], time = trip.home.get(id), late = time !== undefined && time > budget, clock = time === undefined ? "" : showClock(clockTime(budget - time));
        return (
          <li key={id} style={{ animationDelay: `${120 + i * 70}ms` }} className={styles.seat}>
            <button
              type="button" disabled={disabled} aria-pressed={selected === id} onClick={() => onPick(id)}
              aria-label={time === undefined ? x.onBoard(name) : late ? x.homeLate(name, clock) : x.homeAt(name, clock)}
              className="group flex min-h-11 w-full flex-col items-center rounded-xl py-1 outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#fff4d6]"
            >
              <span className={cn(styles.portrait, selected === id && "ring-[3px] ring-[#ffd564]")}>
                <svg viewBox="0 0 48 48" className={cn("h-full w-full rounded-full", time !== undefined && "opacity-55")} aria-hidden><Bust look={looks[i]} /></svg>
                {time !== undefined && (
                  <span aria-hidden className={cn(styles.arrival, "tabular-nums", late ? "bg-danger text-red-950" : "bg-success text-emerald-950")}>
                    {late ? <Clock strokeWidth={3} /> : <Check strokeWidth={3.6} />}{clock}
                  </span>
                )}
              </span>
              <span aria-hidden className={cn(styles.city, "mt-1.5 max-w-full hyphens-manual text-center font-display font-semibold leading-[1.02]", time !== undefined && "text-muted-foreground")}>{name === "Shijiazhuang" ? "Shijia\u00adzhuang" : name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
