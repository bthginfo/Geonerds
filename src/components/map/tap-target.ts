/**
 * What a tap on the world map means. Countries can be a few pixels wide on a
 * phone while a fingertip covers about 40, so a tap that could mean several
 * small countries zooms in first instead of costing the player a try.
 */
export interface TapDot { ccn3: string; /** Distance from the finger, px. */ distance: number; x: number; y: number }
export interface TapLand { ccn3: string; /** Rough on-screen size of the main landmass, px. */ size: number }

export type TapResult =
  | { kind: "pick"; ccn3: string }
  | { kind: "zoom"; factor: number }
  | { kind: "none" };

/** Below this on-screen size a neighbour is easily hit by accident. */
export const SMALL_PX = 24;
const TINY_PX = 16;
const CLOSE_DOT_PX = 14;
const SEA_REACH_PX = 22;

export function resolveTap({ dots, dotRadius, direct, around, touch, canZoom }: {
  dots: readonly TapDot[];
  /** Radius of the drawn dots, px. */
  dotRadius: number;
  /** The country exactly under the finger. */
  direct: TapLand | null;
  /** Countries within a fingertip of the tap (may include `direct`). */
  around: readonly TapLand[];
  touch: boolean;
  canZoom: boolean;
}): TapResult {
  const near = [...dots].sort((a, b) => a.distance - b.distance);
  const onDot = near[0] && near[0].distance <= dotRadius + (touch ? 6 : 3) ? near[0] : null;
  // Open sea next to a lone island dot still means that island.
  const seaDot = !direct && near[0] && near[0].distance <= (touch ? SEA_REACH_PX : dotRadius + 8) ? near[0] : null;
  const dot = onDot ?? seaDot;
  const chosen = dot?.ccn3 ?? direct?.ccn3;
  const chosenSize = dot ? 0 : direct?.size ?? 0;

  if (touch && canZoom && (chosen ? chosenSize < SMALL_PX : around.length > 1)) {
    const rivalDots = near.filter((d) => d.ccn3 !== chosen && d.distance <= dotRadius + CLOSE_DOT_PX);
    const rivalLand = around.filter((c) => c.ccn3 !== chosen && !rivalDots.some((d) => d.ccn3 === c.ccn3));
    const ambiguous = rivalDots.length > 0
      || rivalLand.some((c) => c.size < SMALL_PX)
      || (!dot && chosenSize < TINY_PX && rivalLand.length > 0);
    if (ambiguous) {
      const gap = dot && rivalDots.length ? Math.min(...rivalDots.map((d) => Math.hypot(d.x - dot.x, d.y - dot.y))) : 14;
      const smallest = Math.min(SMALL_PX, ...rivalLand.map((c) => c.size), dot ? SMALL_PX : chosenSize);
      const factor = Math.max(40 / Math.max(1, gap), 34 / Math.max(2, smallest));
      return { kind: "zoom", factor: Math.max(2.5, Math.min(9, factor)) };
    }
  }
  return chosen ? { kind: "pick", ccn3: chosen } : { kind: "none" };
}
