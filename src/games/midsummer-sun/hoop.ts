import { DECLINATION, FULL_DAY, runningWay, type SolsticeDay } from "./sun";

/**
 * The wreath is the sun's daily circle. While the player guesses it stands
 * upright, a clock with noon at the top, and the horizon is the line between
 * its two handles. For the real day it tips over around that line to the slope
 * the circle has at this latitude. Because it turns around the horizon, the
 * share above the ground, the length of the day, stays the same.
 */
export interface Hoop {
  /** 1 upright, cos(latitude) at the true slope. */
  slope: number;
  /** Minus the cosine of half the day: how far the middle stands above the horizon. Beyond ±1 the sun never sets or never rises. */
  level: number;
  /** Extra height in radii. The sun is drawn far too large, so a midnight sun needs a little more room above the ground. */
  lift: number;
  /** 1 when the sun runs from left to right, -1 from right to left. */
  way: number;
}

/** Radius of the drawn sun in radii of the wreath. */
export const SUN_SIZE = 0.3;
const RAD = Math.PI / 180;

/** Half the day as an angle in radians, 0 to π. */
export const halfAngle = (minutes: number) => (Math.PI * minutes) / FULL_DAY;

export const uprightHoop = (minutes: number): Hoop => ({ slope: 1, level: -Math.cos(halfAngle(minutes)), lift: 0, way: 1 });

/** The true circle over a place, for a day of this many minutes. */
export function trueHoop(lat: number, minutes: number, day: SolsticeDay): Hoop {
  // Beyond 80 degrees the circle would be a mere line: keep a narrow ellipse.
  const slope = Math.max(0.17, Math.cos(lat * RAD)), way = runningWay(lat, day);
  if (minutes > 0 && minutes < FULL_DAY) return { slope, level: -Math.cos(halfAngle(minutes)), lift: 0, way };
  const height = Math.sin(Math.abs(lat) * RAD) * Math.tan(Math.abs(DECLINATION[day]) * RAD), up = minutes > 0;
  const level = (up ? height : -height) / slope;
  const edge = slope * (up ? level - 1 : level + 1);
  const lift = up ? Math.max(0, SUN_SIZE * 1.12 - edge) : Math.min(0, -SUN_SIZE * 1.12 - edge);
  return { slope, level, lift, way };
}

export const mixHoop = (a: Hoop, b: Hoop, t: number): Hoop => ({
  slope: a.slope + (b.slope - a.slope) * t, level: a.level + (b.level - a.level) * t, lift: a.lift + (b.lift - a.lift) * t, way: a.way + (b.way - a.way) * t,
});

/** Height above the horizon in radii at an hour angle in radians, 0 at noon. */
export const heightOnHoop = (hoop: Hoop, hour: number) => hoop.slope * (Math.cos(hour) + hoop.level) + hoop.lift;

/** A point of the wreath: x from the middle, y down from the horizon, both in radii. */
export const hoopPoint = (hoop: Hoop, hour: number) => ({ x: hoop.way * Math.sin(hour), y: -heightOnHoop(hoop, hour) });

/** Where the middle of the wreath stands, y down from the horizon in radii. */
export const hoopMiddle = (hoop: Hoop) => -(hoop.slope * hoop.level + hoop.lift);

/**
 * The sun rides on the wreath. Near the horizon it sinks away faster than the
 * wreath, so that its upper edge disappears exactly at sunset although the disc
 * is much too large.
 */
export function sunOnHoop(hoop: Hoop, hour: number, crosses: boolean) {
  const { x, y } = hoopPoint(hoop, hour), height = -y;
  const near = Math.min(1, Math.max(0, 1 - height / (SUN_SIZE * 2.4))), sunk = crosses ? near * near * (3 - 2 * near) : 0;
  return { x, y: y + SUN_SIZE * 0.92 * sunk, rays: Math.min(1, Math.max(0, height / (SUN_SIZE * 1.2) - (crosses ? 0.1 : 0.35))) };
}
