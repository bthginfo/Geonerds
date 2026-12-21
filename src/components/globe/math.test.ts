import { describe, expect, it } from "vitest";
import { angleBetween, arcPoints, distanceKm, raySphere, slerp, toLatLng, toVec3, wrapLng, dampLng, type Vec3 } from "./math";

describe("globe maths", () => {
  it("round-trips coordinates", () => {
    for (let lat = -85; lat <= 85; lat += 17) for (let lng = -180; lng < 180; lng += 23) {
      const back = toLatLng(toVec3(lat, lng, 3));
      expect(back.lat).toBeCloseTo(lat, 6);
      expect(Math.abs(wrapLng(back.lng - lng))).toBeLessThan(1e-6);
    }
  });
  it("measures known distances", () => {
    expect(distanceKm({ lat: 52.52, lng: 13.405 }, { lat: 48.8566, lng: 2.3522 })).toBeCloseTo(877.5, -1);
    expect(distanceKm({ lat: 0, lng: 179 }, { lat: 0, lng: -179 })).toBeCloseTo(222.4, 0);
    expect(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 })).toBeCloseTo(20015, -1);
  });
  it("walks great circles, also between antipodes", () => {
    const a = toVec3(10, 20), b = toVec3(-40, 170);
    expect(angleBetween(a, slerp(a, b, 0.25))).toBeCloseTo(angleBetween(a, b) / 4, 9);
    const mid = slerp(toVec3(0, 0), toVec3(0, 180), 0.5);
    expect(mid.every(Number.isFinite)).toBe(true);
    expect(angleBetween(toVec3(0, 0), mid)).toBeCloseTo(Math.PI / 2, 6);
    const points = arcPoints(a, b, 10);
    expect(points).toHaveLength(11);
    expect(Math.hypot(...points[5])).toBeGreaterThan(Math.hypot(...points[0]));
  });
  it("hits the near side of the sphere", () => {
    const camera: Vec3 = [3, 0, 0];
    expect(raySphere(camera, [-1, 0, 0])).toEqual([1, 0, 0]);
    expect(raySphere(camera, [0, 1, 0])).toBeNull();
    expect(raySphere(camera, [1, 0, 0])).toBeNull();
  });
  it("eases across the date line the short way", () => {
    expect(Math.abs(dampLng(179, -179, 100, 1) + 179)).toBeLessThan(1e-6);
    expect(dampLng(179, -179, 1, 0.1)).toBeGreaterThan(179);
  });
});
