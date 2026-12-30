/** How the train moves: smoothly off, through the stations without stopping, smoothly in. */

export interface RideLeg { halves: number; ms: number }
export interface RidePlan { legs: RideLeg[]; ms: number; /** Share of the time for speeding up; none if the train is already rolling. */ off: number }
export interface RidePlace { /** Which line of the ride. */ leg: number; /** How far along it, 0 to 1. */ part: number; /** Half hours since departure. */ halves: number; done: boolean }

/** A whole ride never takes longer than this, however many lines it has. */
export const LONGEST_RIDE = 2300;
/** Shares of the ride for speeding up and slowing down. */
const OFF = 0.2, IN = 0.26;

/** Long lines take longer, but not in proportion: nobody wants to watch nineteen hours to Lhasa. */
const legMs = (halves: number) => 150 + 150 * Math.sqrt(halves);

export function planRide(halves: readonly number[], rolling = false): RidePlan {
  const wanted = halves.reduce((sum, time) => sum + legMs(time), 0), pace = Math.min(1, LONGEST_RIDE / wanted);
  const legs = halves.map((time) => ({ halves: time, ms: legMs(time) * pace }));
  return { legs, ms: wanted * pace, off: rolling ? 0 : OFF };
}

/** Distance covered after a share of the time: even speed in the middle, ramps at both ends. */
export function glide(share: number, off = OFF): number {
  const t = Math.min(1, Math.max(0, share)), speed = 1 / (1 - off / 2 - IN / 2);
  if (t < off) return (speed * t * t) / (2 * off);
  if (t <= 1 - IN) return speed * (t - off / 2);
  return 1 - (speed * (1 - t) * (1 - t)) / (2 * IN);
}

export function ridePlace(plan: RidePlan, elapsed: number): RidePlace {
  let left = glide(plan.ms ? elapsed / plan.ms : 1, plan.off) * plan.ms, halves = 0;
  for (let leg = 0; leg < plan.legs.length; leg++) {
    const line = plan.legs[leg];
    if (left < line.ms - 1e-6) return { leg, part: left / line.ms, halves: halves + (left / line.ms) * line.halves, done: false };
    left -= line.ms;
    halves += line.halves;
  }
  return { leg: Math.max(0, plan.legs.length - 1), part: 1, halves, done: true };
}
