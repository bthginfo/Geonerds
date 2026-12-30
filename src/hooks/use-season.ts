"use client";

import { useMemo, useSyncExternalStore } from "react";
import { adventCandles, festivalsAt, previewSeason, seasonAt, type Season } from "@/lib/season";

const preview = typeof window === "undefined" ? undefined : previewSeason(window.location.search);
const readLook = () => (preview === undefined ? seasonAt(new Date()) : preview);
const readFestivals = () => (preview === undefined ? festivalsAt(new Date()) : preview ? [preview] : []).join();

/** An open tab changes its look at midnight, or when the player comes back to it. */
function subscribe(changed: () => void) {
  const timer = window.setInterval(changed, 15_000);
  document.addEventListener("visibilitychange", changed);
  return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", changed); };
}

/** The look of the site: null while rendering on the server, then what the visitor's calendar says. */
export function useSeason(): Season | null {
  return useSyncExternalStore(subscribe, readLook, () => null);
}

/** Candles on the Advent wreath today; a preview outside December shows all four. */
export function useCandles(): number {
  return useSyncExternalStore(subscribe, () => { const now = new Date(); return readLook() !== "advent" ? 0 : now.getMonth() === 11 ? adventCandles(now) : 4; }, () => 0);
}

/** Every festival whose games are listed today, the one with the look first. */
export function useFestivals(): readonly Season[] {
  const names = useSyncExternalStore(subscribe, readFestivals, () => "");
  return useMemo(() => (names ? names.split(",") as Season[] : []), [names]);
}
