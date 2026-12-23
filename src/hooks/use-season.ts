"use client";

import { useSyncExternalStore } from "react";
import { previewSeason, seasonAt, type Season } from "@/lib/season";

const preview = typeof window === "undefined" ? undefined : previewSeason(window.location.search);
const read = () => (preview === undefined ? seasonAt(new Date()) : preview);

/** An open tab changes its look at midnight, or when the player comes back to it. */
function subscribe(changed: () => void) {
  const timer = window.setInterval(changed, 15_000);
  document.addEventListener("visibilitychange", changed);
  return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", changed); };
}

/** Null while rendering on the server, then the visitor's current season. */
export function useSeason(): Season | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
