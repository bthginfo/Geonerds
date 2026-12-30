import { describe, expect, it } from "vitest";
import { angleOf, keyTurn, minutesOf, partsOf, settled, snap, takeHold, turnTo, type Grip } from "./dial";

const HOUR = Math.PI / 24;
/** A finger that walks along the ring in small steps, as pointer events do. */
const walk = (grip: Grip, to: number, steps = 40) => {
  const from = grip.finger;
  for (let step = 1; step <= steps; step++) { const angle = from + ((to - from) * step) / steps; grip = turnTo(grip, Math.atan2(Math.sin(angle), Math.cos(angle))); }
  return grip;
};

describe("the wreath as a dial", () => {
  it("has noon at the top and opens to both sides", () => {
    expect(angleOf(0, -10)).toBeCloseTo(0);
    expect(angleOf(10, 0)).toBeCloseTo(Math.PI / 2);
    expect(angleOf(-10, 0)).toBeCloseTo(-Math.PI / 2);
    expect(minutesOf(takeHold(Math.PI / 2, 0))).toBe(720);
    expect(minutesOf(takeHold(-Math.PI / 2, 0))).toBe(720);
  });

  it("does not jump when a handle is held beside its middle, but comes along when touched far away", () => {
    expect(minutesOf(takeHold(12 * HOUR + 0.2, 720))).toBe(720);
    expect(minutesOf(takeHold(18 * HOUR, 720))).toBe(1080);
    expect(minutesOf(walk(takeHold(12 * HOUR + 0.2, 720), 14 * HOUR + 0.2))).toBe(840);
  });

  it("follows the finger on either side", () => {
    expect(minutesOf(walk(takeHold(12 * HOUR, 720), 17 * HOUR))).toBe(1020);
    expect(minutesOf(walk(takeHold(-12 * HOUR, 720), -17 * HOUR))).toBe(1020);
    expect(minutesOf(walk(takeHold(-12 * HOUR, 720), -5 * HOUR))).toBe(300);
  });

  it("stops at midnight and at noon instead of running over", () => {
    // Three hours beyond midnight: there the angle of the finger is minus 21 hours.
    const night = walk(takeHold(22 * HOUR, 1320), 27 * HOUR);
    expect(minutesOf(night)).toBe(1440);
    // On the way back the handle waits until the finger lies on it again.
    expect(minutesOf(walk(night, -23.5 * HOUR))).toBe(1440);
    expect(minutesOf(walk(night, -28 * HOUR))).toBe(1200);
    const noon = walk(takeHold(2 * HOUR, 120), -3 * HOUR);
    expect(minutesOf(noon)).toBe(0);
    expect(minutesOf(walk(noon, 4 * HOUR))).toBe(240);
    const left = walk(takeHold(-5 * HOUR, 300), 4 * HOUR);
    expect(minutesOf(left)).toBe(0);
    expect(minutesOf(walk(left, -7 * HOUR))).toBe(420);
  });

  it("snaps to five minutes", () => {
    expect(snap(722.4)).toBe(720);
    expect(snap(722.6)).toBe(725);
    expect(snap(-3)).toBe(0);
    expect(snap(1500)).toBe(1440);
    expect(partsOf(1050)).toEqual({ hours: 17, minutes: 30 });
    expect(partsOf(839.7)).toEqual({ hours: 14, minutes: 0 });
  });

  it("forgives the slip of a finger that leaves the glass", () => {
    const steady = [{ at: 0, minutes: 1000 }, { at: 200, minutes: 1010 }, { at: 390, minutes: 1015 }];
    expect(settled(steady, 400)).toBe(1010);
    const swipe = [{ at: 0, minutes: 600 }, { at: 40, minutes: 700 }, { at: 80, minutes: 800 }];
    expect(settled(swipe, 85)).toBe(800);
    expect(settled([{ at: 0, minutes: 900 }], 5)).toBe(900);
  });

  it("listens to the keys of a slider", () => {
    expect(keyTurn("ArrowUp", 720)).toBe(725);
    expect(keyTurn("ArrowLeft", 720)).toBe(715);
    expect(keyTurn("PageUp", 1410)).toBe(1440);
    expect(keyTurn("PageDown", 720)).toBe(660);
    expect(keyTurn("Home", 720)).toBe(0);
    expect(keyTurn("End", 720)).toBe(1440);
    expect(keyTurn("a", 720)).toBeNull();
  });
});
