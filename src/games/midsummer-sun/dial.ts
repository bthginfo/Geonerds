import { FULL_DAY } from "./sun";

/** Turning the wreath: from a finger on the ring to a length of day. */

export const STEP = 5;
export const HALF_DAY = FULL_DAY / 2;
const TAU = Math.PI * 2;

export const clampMinutes = (minutes: number) => Math.min(FULL_DAY, Math.max(0, minutes));
export const snap = (minutes: number) => clampMinutes(Math.round(minutes / STEP) * STEP);
export const partsOf = (minutes: number) => { const whole = Math.round(minutes); return { hours: Math.floor(whole / 60), minutes: whole % 60 }; };

/** Angle of a point seen from the middle of the wreath: 0 at noon, growing clockwise, -π to π. */
export const angleOf = (x: number, y: number) => Math.atan2(x, -y);
const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * One drag. It follows the finger from where it took hold, so a handle that is
 * touched a little beside its middle does not jump. At noon and at midnight it
 * stops instead of running over to the other side.
 */
export interface Grip {
  /** 1 on the right half, -1 on the left. */
  side: 1 | -1;
  finger: number;
  /** Angle of the handle on this side, 0 to π. Beyond the ends it goes on counting where the finger is, so that the handle lies under it again on the way back. */
  angle: number;
}

/** How far beside a handle a finger still takes hold of it; further away the handle jumps to the finger. */
const REACH = 0.3;

export function takeHold(finger: number, minutes: number): Grip {
  const angle = (minutes / FULL_DAY) * Math.PI, side = finger < 0 ? -1 : 1;
  // At noon and midnight both handles lie on top of each other: either side will do.
  return { side, finger, angle: Math.abs(Math.abs(finger) - angle) < REACH ? angle : Math.abs(finger) };
}

export function turnTo(grip: Grip, finger: number): Grip {
  const angle = grip.angle + turnBetween(grip.finger, finger) * grip.side;
  // Whoever draws circles does not have to unwind all of them.
  return { side: grip.side, finger, angle: Math.min(TAU, Math.max(-Math.PI, angle)) };
}

export const minutesOf = (grip: Grip) => snap((grip.angle / Math.PI) * FULL_DAY);

/**
 * A finger always slips a little when it leaves the glass. When the value only
 * trembled in the last moment, the one before is what the player saw and meant.
 */
export function settled(history: readonly { at: number; minutes: number }[], now: number, moment = 70, tremble = 15): number {
  const last = history[history.length - 1];
  const before = [...history].reverse().find((entry) => now - entry.at >= moment) ?? history[0];
  return Math.abs(last.minutes - before.minutes) <= tremble ? before.minutes : last.minutes;
}

/** Arrow keys turn by five minutes, page keys by an hour, Home and End go to the ends; null for every other key. */
export function keyTurn(key: string, minutes: number): number | null {
  switch (key) {
    case "ArrowUp": case "ArrowRight": return clampMinutes(minutes + STEP);
    case "ArrowDown": case "ArrowLeft": return clampMinutes(minutes - STEP);
    case "PageUp": return clampMinutes(minutes + 60);
    case "PageDown": return clampMinutes(minutes - 60);
    case "Home": return 0;
    case "End": return FULL_DAY;
    default: return null;
  }
}
