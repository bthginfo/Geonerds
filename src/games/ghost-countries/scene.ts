import type { Spot } from "@/games/jigsaw/region";
import type { GhostShape } from "./outline";
import type { Plane } from "./plane";

/** What the picture shows in one round. The rules live elsewhere: the stage only plays what happened. */
export interface Scene {
  plane: Plane;
  /** The bodies of the ghost: two for a pair, none for islands that have no outline. */
  shapes: readonly GhostShape[];
  /** Easy: floats over the map. Medium: waits beside it. Hard: hides under a sheet. */
  look: "map" | "outline" | "sheet";
  /** Countries that take part, by code. */
  homes: readonly string[];
  /** Shows where it broke apart. */
  seams: boolean;
  /** The big one at the end: bats scatter when it appears. */
  grand: boolean;
  /** The place its story is about. */
  spot?: { at: Spot; name: string };
}

/** Round the clock: from 0 to 1, slow at both ends. */
export const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));
/** How much of the way to a goal is done in `dt` seconds, whatever the frame rate. */
export const step = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
