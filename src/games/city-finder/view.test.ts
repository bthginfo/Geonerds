import { describe, expect, it } from "vitest";
import { bleedFor, focusView, freeBox, HOME, MIN_REVEAL_K, type View } from "./view";

const phone = { w: 390, h: 530 }, phoneDock = { w: 390, h: 190 };
const desk = { w: 880, h: 742 }, deskDock = { w: 448, h: 206 };
const shown = (view: View, point: readonly [number, number]) => [point[0] * view.k + view.x, point[1] * view.k + view.y];

describe("view after an answer", () => {
  it("uses the larger part next to the answer bar", () => {
    expect(freeBox(phone, null)).toEqual({ x: 0, y: 0, w: 390, h: 530 });
    expect(freeBox(phone, phoneDock)).toEqual({ x: 0, y: 0, w: 390, h: 340 });
    expect(freeBox(desk, deskDock)).toEqual({ x: 0, y: 0, w: 880, h: 536 });
    // A phone on its side: the bar takes the left half, the map keeps the right one.
    expect(freeBox({ w: 844, h: 256 }, deskDock)).toEqual({ x: 448, y: 0, w: 396, h: 256 });
  });

  it("stays put when both points are already in the clear", () => {
    expect(focusView([[120, 120], [260, 240]], phone, phoneDock, HOME, 20)).toBeNull();
    expect(focusView([], phone, phoneDock, HOME, 20)).toBeNull();
  });

  it("lifts a place in the south above the answer bar and moves no further than needed", () => {
    const points = [[180, 380], [240, 440]] as const;
    const view = focusView(points, phone, phoneDock, HOME, 20)!;
    expect(view.k).toBe(1);
    expect(view.x).toBeCloseTo(0);
    for (const point of points) expect(shown(view, point)[1]).toBeLessThanOrEqual(340 - 20);
    expect(shown(view, points[1])[1]).toBeGreaterThan(300);
  });

  it("backs off for a guess at the other end of the country", () => {
    for (const [size, dock] of [[phone, phoneDock], [desk, deskDock]] as const) {
      const points = [[size.w * 0.3, 30], [size.w * 0.6, size.h - 90]] as const;
      const view = focusView(points, size, dock, HOME, 20)!;
      expect(view.k).toBeLessThan(1);
      expect(view.k).toBeGreaterThanOrEqual(MIN_REVEAL_K);
      for (const point of points) {
        const [x, y] = shown(view, point);
        expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(size.w);
        expect(y).toBeGreaterThan(10); expect(y).toBeLessThan(size.h - dock.h);
      }
    }
  });

  it("comes closer when pin and city lie on top of each other", () => {
    const view = focusView([[200, 200], [210, 204]], phone, phoneDock, HOME, 20)!;
    expect(view.k).toBeCloseTo(2.5);
    const near = focusView([[200, 200], [240, 200]], phone, phoneDock, HOME, 20)!;
    expect(near.k).toBeGreaterThan(1.3);
    expect(near.k).toBeLessThan(1.5);
  });

  it("never shows more than the land that is drawn", () => {
    for (const [size, dock] of [[phone, phoneDock], [desk, deskDock]] as const) {
      const bleed = bleedFor(size);
      for (const points of [[[4, 60], [12, 64]], [[size.w - 6, 90], [size.w - 3, 95]], [[size.w / 2, 5], [size.w / 2, 9]], [[10, 20], [size.w - 10, size.h - 80]]] as [number, number][][]) {
        const view = focusView(points, size, dock, HOME, 20)!;
        expect(-view.x / view.k).toBeGreaterThanOrEqual(-bleed.x - 1e-6);
        expect((size.w - view.x) / view.k).toBeLessThanOrEqual(size.w + bleed.x + 1e-6);
        expect(-view.y / view.k).toBeGreaterThanOrEqual(-bleed.top - 1e-6);
      }
    }
  });
});
