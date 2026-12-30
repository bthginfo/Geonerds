import { describe, expect, it } from "vitest";
import { placeById } from "./places";
import { dayLength, FULL_DAY, heightAt, midnightHeight, noonHeight, noonSide, RISING_HEIGHT, runningWay } from "./sun";

/**
 * Published lengths of 21 June and 21 December 2027 in minutes, for the same
 * coordinates: api.sunrise-sunset.org and the US Naval Observatory
 * (aa.usno.navy.mil, whose clock times are rounded to the minute).
 */
const PUBLISHED: readonly (readonly [string, number, number, number, number])[] = [
  ["reykjavik", 1269.5, 1269, 247.8, 247], ["helsinki", 1136.2, 1136, 349.4, 349], ["stockholm", 1117.5, 1117, 365.2, 365], ["oslo", 1130.2, 1130, 354.4, 354],
  ["berlin", 1010.3, 1010, 459.3, 459], ["london", 998.5, 998, 469.9, 469], ["paris", 971.0, 971, 495.0, 495], ["rome", 913.9, 914, 547.7, 548], ["istanbul", 907.8, 908, 553.5, 554],
  ["newyork", 905.7, 906, 555.4, 556], ["cairo", 845.0, 845, 612.7, 612], ["riyadh", 820.4, 820, 636.3, 636], ["dubai", 822.5, 823, 634.3, 634], ["casablanca", 863.0, 863, 595.6, 595],
  ["tokyo", 874.6, 874, 584.6, 584], ["mexicocity", 798.3, 798, 657.6, 657], ["khartoum", 783.0, 783, 672.5, 673], ["nairobi", 722.9, 723, 731.9, 732], ["singapore", 732.0, 732, 722.8, 723],
  ["quito", 726.8, 727, 728.1, 728], ["lima", 685.1, 685, 770.1, 770], ["rio", 643.7, 643, 812.7, 813], ["capetown", 593.7, 594, 865.0, 865], ["sydney", 593.9, 594, 864.7, 864],
  ["auckland", 578.0, 578, 881.5, 881], ["ushuaia", 432.7, 432, 1039.9, 1040],
];

describe("the length of the day", () => {
  it.each(PUBLISHED)("matches both published tables in %s", (id, juneA, juneB, decemberA, decemberB) => {
    const june = dayLength(placeById(id), "june"), december = dayLength(placeById(id), "december");
    expect(Math.abs(june - juneA)).toBeLessThan(0.9);
    expect(Math.abs(june - juneB)).toBeLessThan(1.2);
    expect(Math.abs(december - decemberA)).toBeLessThan(0.9);
    expect(Math.abs(december - decemberB)).toBeLessThan(1.2);
  });

  it("knows places where the Naval Observatory sees the sun all day or not at all", () => {
    for (const id of ["tromso", "longyearbyen", "murmansk", "hammerfest", "kiruna", "utqiagvik", "ilulissat"]) expect(dayLength(placeById(id)), id).toBe(FULL_DAY);
    for (const id of ["southpole", "mcmurdo", "neumayer", "vostok", "concordia", "belgrano"]) expect(dayLength(placeById(id)), id).toBe(0);
  });

  it("grows without a jump from pole to pole in June, and shrinks in December", () => {
    for (let lat = -89; lat < 89; lat++) {
      expect(dayLength({ lat: lat + 1, lng: 0 })).toBeGreaterThanOrEqual(dayLength({ lat, lng: 0 }));
      expect(dayLength({ lat: lat + 1, lng: 0 }, "december")).toBeLessThanOrEqual(dayLength({ lat, lng: 0 }, "december"));
    }
  });

  it("does not care about the longitude by more than seconds", () => {
    for (const lat of [-40, 0, 35, 60]) for (const lng of [-170, -60, 90, 179]) expect(Math.abs(dayLength({ lat, lng }) - dayLength({ lat, lng: 0 }))).toBeLessThan(0.2);
  });
});

describe("the way of the sun", () => {
  it("stands overhead near the Tropic of Cancer and low in the north and the south", () => {
    expect(noonHeight(23.44)).toBeGreaterThan(89.9);
    expect(noonHeight(59.33)).toBeCloseTo(54.1, 0);
    expect(noonHeight(-54.8)).toBeCloseTo(11.8, 0);
    expect(noonHeight(-77.85)).toBeLessThan(RISING_HEIGHT);
    expect(midnightHeight(69.65)).toBeGreaterThan(0);
    expect(midnightHeight(64.15)).toBeLessThan(RISING_HEIGHT);
  });

  it("runs from left to right in the south of the sky and the other way round in the north", () => {
    expect([noonSide(52.5), runningWay(52.5)]).toEqual(["south", 1]);
    expect([noonSide(-33.9), runningWay(-33.9)]).toEqual(["north", -1]);
    // North of the equator but south of the overhead sun.
    expect([noonSide(13.76), runningWay(13.76)]).toEqual(["north", -1]);
    expect([noonSide(13.76, "december"), runningWay(13.76, "december")]).toEqual(["south", 1]);
  });

  it("touches the horizon at half the length of the day", () => {
    for (const lat of [-50, -20, 0, 30, 60]) {
      const half = (dayLength({ lat, lng: 0 }) / FULL_DAY) * 180;
      expect(Math.abs(heightAt(lat, half) - RISING_HEIGHT)).toBeLessThan(0.05);
    }
  });
});
