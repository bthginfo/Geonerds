import type { Locale } from "@/lib/types";
import type { Point, Ring } from "./plane";

/** Outline of the paper fish, in the units of its drawing: 112 wide, nose to the right. */
export const FISH_BODY = "M-34 0C-22-20 0-26 20-22 38-18 48-8 52 1 47 11 36 19 20 22 0 26-22 19-34 0z";
export const FISH_TAIL = "M-26 0L-52-22C-46-8-46 8-52 22z";

type ShapeId = "fish" | "bean" | "crescent" | "boot";

/** Coasts around the point 0, 0, for writing 12 pixels high. The fish is what gives the joke away on the easy maps. */
const SHAPES: Record<ShapeId, readonly number[]> = {
  fish: [-26, -11, -24.5, -11.6, -22.4, -7.6, -21.4, -8, -19, -3.6, -17.6, -3.2, -14.6, -6.8, -12, -7.4, -10.4, -9.8, -7, -10.6, -5.2, -13.4, -1, -13, 1.6, -14.6, 5.6, -13, 9.6, -13.2, 12, -11, 16.4, -10, 18.4, -7.6, 21.4, -6.4, 22.4, -3.8, 25.2, -2, 25.8, 0.6, 24, 2, 23.8, 4.4, 20.4, 5.6, 19.4, 8.2, 15.6, 8.8, 13.4, 11.2, 9.6, 10.8, 6.6, 13, 2.6, 11.8, -0.8, 13, -3.6, 10.8, -7.6, 10.4, -9.4, 7.8, -12.6, 7, -14.4, 4.4, -17.6, 3.2, -19.6, 5.8, -20.8, 5.4, -22.6, 9.8, -24.6, 9.2, -26, 12, -26.8, 10.6, -25, 5.2, -25.6, 3, -23.8, 0.4, -25, -2.6, -24.4, -5],
  bean: [-20, -3, -18.6, -7.4, -14.8, -8.2, -13, -11, -8.6, -10.2, -5.6, -11.8, -2, -9.4, 1.4, -9.6, 4.2, -6.8, 8.4, -7.4, 11.6, -10, 15.8, -9, 18.2, -5.8, 21, -4.4, 20.4, -0.4, 21.6, 2.8, 18.4, 5, 17, 8.4, 12.6, 8, 9.8, 10.2, 6.2, 8.2, 2.6, 9.4, 0.2, 6.6, -3.6, 7.4, -6.4, 10, -10.6, 8.8, -13, 10.6, -16.4, 7.8, -17.4, 4, -20.6, 2],
  crescent: [-19, 4.6, -18.4, 0.4, -20, -3, -16.8, -6.4, -16.2, -9.6, -11.6, -10, -8.8, -12.4, -4.4, -11, -0.6, -12.2, 3.2, -9.6, 7.4, -10, 9.8, -7, 14, -6.2, 15.2, -2.8, 18.6, -1, 18, 2.8, 20.4, 6, 17.4, 8.6, 14.6, 7.2, 13.4, 3.8, 9.8, 2.2, 8.4, -0.6, 4.4, -1, 1.8, -3.4, -2.4, -2.4, -5.8, -3.6, -8.4, -0.8, -11.8, 0, -12.2, 3.4, -14.6, 6, -14, 9.4, -17.6, 9.8],
  boot: [-8, -14, -3.6, -15, -1.4, -12.8, 3, -13.8, 6.4, -11, 6, -7.2, 8.8, -4.4, 7.6, -0.8, 10, 2, 14.2, 2.4, 17.6, 5.2, 21, 5.8, 21.6, 9.4, 18, 11.8, 14.4, 10.6, 10.6, 12.4, 6.8, 11, 3.4, 12.8, -0.8, 10.8, -4, 11.8, -6.8, 8.6, -6, 4.8, -8.8, 1.6, -7.8, -2.2, -10.6, -5, -9.6, -9],
};

export function islandRing(shape: ShapeId, [x, y]: Point, font: number): Ring {
  const scale = font / 12, numbers = SHAPES[shape], ring: Point[] = [];
  for (let i = 0; i < numbers.length; i += 2) ring.push([x + numbers[i] * scale, y + numbers[i + 1] * scale]);
  return ring;
}

export interface Island {
  shape: ShapeId;
  name: Record<Locale, string>;
  /** Stood on real sea charts although nobody ever landed there. */
  charted?: Record<Locale, string>;
}

const OLD_CHARTS = { en: "stood on old charts", de: "stand auf alten Seekarten" };

export const ISLANDS: Record<string, Island> = {
  flounder: { shape: "fish", name: { en: "Flounderland", de: "Flunderland" } },
  carp: { shape: "fish", name: { en: "Carponia", de: "Karpfonien" } },
  trout: { shape: "fish", name: { en: "Troutania", de: "Forellanien" } },
  mackerel: { shape: "fish", name: { en: "Mackerelia", de: "Makrelien" } },
  haddock: { shape: "fish", name: { en: "Haddockia", de: "Schellfischia" } },
  fib: { shape: "bean", name: { en: "Fibland", de: "Flunkerland" } },
  prank: { shape: "crescent", name: { en: "Prankonia", de: "Schabernackia" } },
  nowhere: { shape: "boot", name: { en: "Nowhere Isle", de: "Nirgendwo" } },
  frisland: { shape: "bean", name: { en: "Frisland", de: "Frisland" }, charted: OLD_CHARTS },
  brasil: { shape: "crescent", name: { en: "Hy-Brasil", de: "Hy-Brasil" }, charted: OLD_CHARTS },
  sandy: { shape: "boot", name: { en: "Sandy Island", de: "Sandy Island" }, charted: { en: "stood on maps until 2012", de: "stand noch 2012 auf Karten" } },
};
