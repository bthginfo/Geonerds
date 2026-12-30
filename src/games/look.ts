import type { CSSProperties } from "react";
import type { GameId } from "@/lib/types";

/**
 * One accent hue per game (OKLCH). Everything built on --primary follows it
 * inside .game-scope, so a game is recognisable from tile to result. Red
 * (15-40) and green (140-165) stay reserved for wrong and right answers.
 */
const HUES: Partial<Record<GameId, number>> = {
  flags: 258, "flag-scratch": 55, colorflag: 330, "flag-pie": 205, "flag-mosaic": 285, "atlas-match": 190,
  "geo-groups": 300, "letter-atlas": 240, "place-trails": 222, "geo-brackets": 48, "rare-finds": 315,
  "map-click": 235, "five-pins": 268, "sky-courier": 228, "city-finder": 210, "size-up": 185, outline: 292, "country-radar": 195,
  pin: 45, jigsaw: 250, draw: 218, "atlas-blast": 320, waters: 232, adastra: 72,
  grid: 276, minesweeper: 212, "border-chain": 200, connections: 272, neighbors: 296, route: 60, "world-empire": 352,
  capitals: 62, "speed-duel": 42, "higher-lower": 188, ranking: 244, origin: 342, nameall: 205, millionaire: 278,
  "country-golf": 128, "balloon-voyage": 52,
  "sleigh-drop": 200, "advent-doors": 355, "midnight-chase": 282, "flag-fireworks": 325, "chick-parade": 95,
  "sunset-lanterns": 185, "journey-home": 88, "halfway-hearts": 2, "powder-planet": 328, "fools-atlas": 222, "midsummer-sun": 112, "sea-of-lights": 76, "ghost-countries": 300, "advent-calendar": 174,
  daily: 48, weekly: 285,
};

export const gameHue = (id: string): number => HUES[id as GameId] ?? 258;

/** Put on an element with the class "game-scope". */
export const gameStyle = (id: string) => ({ "--game-hue": gameHue(id) }) as CSSProperties;
