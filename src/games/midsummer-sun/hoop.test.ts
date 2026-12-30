import { describe, expect, it } from "vitest";
import { halfAngle, heightOnHoop, hoopPoint, sunOnHoop, trueHoop, uprightHoop } from "./hoop";
import { PLACES } from "./places";
import { minutesAt } from "./rounds";
import { FULL_DAY, noonHeight } from "./sun";

describe("the hoop", () => {
  it("shows the same share of the day upright and tipped over", () => {
    for (const place of PLACES) for (const day of ["june", "december"] as const) {
      const minutes = minutesAt(place, day), hoop = trueHoop(place.lat, minutes, day);
      if (minutes === 0) for (let hour = -3.14; hour < 3.14; hour += 0.1) expect(heightOnHoop(hoop, hour), place.id).toBeLessThan(0);
      else if (minutes === FULL_DAY) for (let hour = -3.14; hour < 3.14; hour += 0.1) expect(heightOnHoop(hoop, hour), place.id).toBeGreaterThan(0);
      else for (const around of [uprightHoop(minutes), hoop]) {
        expect(heightOnHoop(around, halfAngle(minutes))).toBeCloseTo(0, 6);
        expect(heightOnHoop(around, 0)).toBeGreaterThan(0);
        expect(heightOnHoop(around, Math.PI)).toBeLessThan(0);
      }
    }
  });

  it("carries the noon sun highest where it really stands highest", () => {
    const height = (id: string) => { const place = PLACES.find((one) => one.id === id)!; return heightOnHoop(trueHoop(place.lat, minutesAt(place), "june"), 0); };
    expect(height("havana")).toBeGreaterThan(height("rome"));
    expect(height("rome")).toBeGreaterThan(height("stockholm"));
    expect(height("sydney")).toBeGreaterThan(height("ushuaia"));
    expect(noonHeight(-54.8)).toBeLessThan(noonHeight(-33.9));
  });

  it("lets the sun rise on the left in the north and on the right in the south", () => {
    const morning = (lat: number, minutes: number) => hoopPoint(trueHoop(lat, minutes, "june"), -1).x;
    expect(morning(52.5, 1010)).toBeLessThan(0);
    expect(morning(-33.9, 594)).toBeGreaterThan(0);
  });

  it("hides the big drawn sun exactly at sunset", () => {
    const hoop = trueHoop(52.5, 1010, "june"), half = halfAngle(1010);
    expect(sunOnHoop(hoop, half - 0.25, true).y).toBeLessThan(0.2);
    // The upper edge of the disc (0.86 of its radius) reaches the horizon.
    expect(sunOnHoop(hoop, half, true).y - 0.3 * 0.86).toBeGreaterThanOrEqual(0);
    expect(sunOnHoop(hoop, half - 0.12, true).y - 0.3 * 0.86).toBeLessThan(0);
  });
});
