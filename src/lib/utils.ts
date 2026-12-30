import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number, locale: string) {
  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US").format(Math.round(n));
}

/** Dates are written the British way in English: 24 December. */
export const dateLocale = (locale: string) => (locale === "de" ? "de-DE" : "en-GB");

/** 1:05, or 3.8 s below a minute. */
export function formatTime(ms: number, locale: string = "en") {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  if (m > 0) return `${m}:${String(s).padStart(2, "0")}`;
  return `${s}${locale === "de" ? "," : "."}${tenths} s`;
}

export function shuffle<T>(arr: readonly T[], random: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sample<T>(arr: readonly T[], n: number, random: () => number = Math.random): T[] {
  return shuffle(arr, random).slice(0, Math.max(0, n));
}

export function pickOne<T>(arr: readonly T[], random: () => number = Math.random): T {
  return arr[Math.floor(random() * arr.length)];
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** How far an animation has come, 0 to 1. A frame's own time can lie just before the start, so it must not go below 0. */
export function tweenAt(now: number, start: number, span: number) {
  return clamp((now - start) / span, 0, 1);
}

/** Great-circle distance in km between two [lng, lat] points. */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
