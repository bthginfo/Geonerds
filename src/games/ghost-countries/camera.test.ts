import { describe, expect, it } from "vitest";
import type { Box } from "@/games/jigsaw/region";
import { ease, fit, fromScreen, hold, MAX_ZOOM, reveal, toScreen, zoomAt, type Rect } from "./camera";

const size = { width: 390, height: 600 }, region: Box = [[-1500, -1000], [1500, 1000]], free: Rect = { x: 0, y: 150, w: 390, h: 450 };

describe("camera", () => {
  const base = fit(region, free, size);

  it("shows the whole region in the free part of the picture", () => {
    const [ax, ay] = toScreen(base, size, region[0]), [bx, by] = toScreen(base, size, region[1]);
    expect(ax).toBeCloseTo(0); expect(bx).toBeCloseTo(390);
    expect((ay + by) / 2).toBeCloseTo(375);
    expect(ay).toBeGreaterThanOrEqual(150); expect(by).toBeLessThanOrEqual(600);
  });

  it("goes there and back between screen and map", () => {
    const at = fromScreen(base, size, [123, 456]);
    expect(toScreen(base, size, at)[0]).toBeCloseTo(123);
    expect(toScreen(base, size, at)[1]).toBeCloseTo(456);
  });

  it("zooms around the finger and stops at both ends", () => {
    const finger = [300, 420] as [number, number], under = fromScreen(base, size, finger), near = zoomAt(base, 3, finger, size, base);
    expect(near.k).toBeCloseTo(base.k * 3);
    expect(toScreen(near, size, under)[0]).toBeCloseTo(300);
    expect(toScreen(near, size, under)[1]).toBeCloseTo(420);
    expect(zoomAt(base, 100, finger, size, base).k).toBeCloseTo(base.k * MAX_ZOOM);
    expect(zoomAt(near, 0.01, finger, size, base).k).toBeCloseTo(base.k);
  });

  it("never loses the region while it is moved", () => {
    const near = zoomAt(base, 4, [195, 375], size, base);
    const far = hold({ ...near, cx: 99_999, cy: -99_999 }, region, free, size, base);
    expect(toScreen(far, size, region[1])[0]).toBeCloseTo(390);
    expect(toScreen(far, size, region[0])[1]).toBeCloseTo(150);
    expect(hold({ ...base, cx: 500 }, region, free, size, base)).toEqual(base);
  });

  it("moves only as far as it has to for an answer", () => {
    const small: Box = [[100, 600], [300, 800]], above: Rect = { x: 10, y: 160, w: 370, h: 200 }, view = reveal(base, small, above, size);
    expect(view.k).toBe(base.k);
    expect(toScreen(view, size, small[1])[1]).toBeCloseTo(360);
    expect(reveal(view, small, above, size)).toEqual(view);
    expect(reveal(base, region, above, size).k).toBeLessThan(base.k);
  });

  it("arrives", () => {
    let view = base;
    const goal = zoomAt(base, 5, [30, 200], size, base);
    for (let i = 0; i < 240; i++) view = ease(view, goal, 1 / 60);
    expect(view).toEqual(goal);
  });
});
