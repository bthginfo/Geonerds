import { halfAngle, mixHoop, trueHoop, uprightHoop, type Hoop } from "./hoop";
import { guessHeight, lightAt, mixLight, smooth, type Light } from "./light";
import { flowerHour } from "./wreath";
import { FULL_DAY, heightAt, hourAtHeight, type SolsticeDay } from "./sun";

/**
 * What a frame shows, as a function of time alone. So the end of a film is
 * always the exact truth, however many frames a phone manages in between.
 */

const RAD = Math.PI / 180;
const TURN = Math.PI * 2;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The wreath tips over and night falls; then the sun runs a whole day in this time. */
const TIP = 640;
const DAY = 3600;
const SETTLE = 300;

export interface Shot {
  hoop: Hoop;
  /** 0 where the player turned the wreath, 1 where the real day plays. */
  moved: number;
  /** The sun as an hour angle, 0 at noon; null while it never rises. */
  sun: number | null;
  light: Light;
  /** Minutes of daylight so far. */
  counted: number;
  lit: (hour: number) => number;
  open: (flower: number) => number;
}
export interface Film { duration: number; at: (ms: number) => Shot }

/** Light on the leaves when the light has come `reach` radians beyond them. */
const litBy = (reach: number) => clamp01(reach / 0.16 + 0.5);
/** A flower stands in the middle of its hour and is fully open when that hour is over. */
const openBy = (reach: number) => clamp01(reach / (TURN / 48));

/** The wreath in the player's hand: as much light as they pull open, half on each side of noon. */
export function guessShot(minutes: number): Shot {
  const half = halfAngle(minutes);
  // At the ends nothing stays half open: no light means no light.
  const reach = (hour: number) => (minutes <= 0 ? -1 : minutes >= FULL_DAY ? 1 : half - Math.abs(wrap(hour)));
  return { hoop: uprightHoop(minutes), moved: 0, sun: minutes > 0 ? 0 : null, light: lightAt(guessHeight(minutes)), counted: minutes, lit: (hour) => litBy(reach(hour)), open: (flower) => openBy(reach(flowerHour(flower))) };
}

/** From the guess to the real day of a place. */
export function dayFilm(lat: number, day: SolsticeDay, minutes: number, guess: number): Film {
  const before = guessShot(guess), hoop = trueHoop(lat, minutes, day), half = halfAngle(minutes);
  // It starts in the night before and ends in the last glow of the evening. A polar night ends at noon, when it is brightest.
  const start = minutes > 0 ? -hourAtHeight(lat, -8, day) * RAD : -1.5, end = minutes > 0 ? hourAtHeight(lat, -1.8, day) * RAD : 0;
  const run = Math.max(1500, ((end - start) / TURN) * DAY), night = lightAt(heightAt(lat, start / RAD, day));
  return {
    duration: TIP + run + SETTLE,
    at(ms) {
      const tip = smooth(ms / TIP), hour = ms < TIP ? start * tip : start + (end - start) * clamp01((ms - TIP) / run), last = 1 - smooth(ms / (TIP * 0.75));
      const reach = (at: number) => { const angle = wrap(at); return minutes <= 0 ? -1 : Math.min(minutes >= FULL_DAY ? 1 : half - Math.abs(angle), hour - angle); };
      const both = (now: number, then: number) => (ms < TIP ? then * last : now);
      return {
        hoop: tip >= 1 ? hoop : mixHoop(before.hoop, hoop, tip), moved: tip, sun: minutes > 0 ? hour : ms < TIP * 0.5 && before.sun !== null ? 0 : null,
        light: ms < TIP ? mixLight(before.light, night, tip) : lightAt(heightAt(lat, hour / RAD, day)),
        counted: ms < TIP ? 0 : Math.min(minutes, Math.max(0, ((hour + Math.min(half, Math.PI)) / TURN) * FULL_DAY)),
        lit: (at) => both(litBy(reach(at)), before.lit(at)), open: (flower) => both(openBy(reach(flowerHour(flower))), before.open(flower)),
      };
    },
  };
}

/** Two days race each other: both halves open at the same pace until one city's light runs out. */
const RACE = 3300;
/** The lands stand still until this much light, so that one can look at them first. */
const EARLY = 360;

export function racePace(minutes: readonly [number, number]) {
  const longest = Math.max(...minutes), run = (longest / FULL_DAY) * RACE;
  return {
    duration: 200 + run + SETTLE,
    /** Minutes of light on one side after so many milliseconds. */
    at: (ms: number, side: 0 | 1) => Math.min(minutes[side], clamp01((ms - 200) / run) * longest),
  };
}

/** One half of a split wreath with so many minutes of light; before the answer all its flowers are closed. */
export function halfShot(minutes: number): Shot {
  const open = guessShot(minutes), stage = Math.max(EARLY, minutes);
  return { ...open, hoop: uprightHoop(stage), sun: 0, light: lightAt(guessHeight(stage) + 3) };
}
