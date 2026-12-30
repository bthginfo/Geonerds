import { describe, expect, it } from "vitest";
import type { Rect, Size } from "./camera";
import { buttonsOf, clearOf, layoutFor } from "./layout";

const BAR = 61, DOCK = 236;
const SCREENS: Size[] = [[320, 568], [360, 640], [375, 667], [390, 664], [390, 844], [430, 932], [568, 320], [667, 375], [844, 390], [932, 430], [768, 1024], [1024, 768], [1024, 1366], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080]].map(([width, height]) => ({ width, height }));
const all = SCREENS.flatMap((size) => [true, false].map((free) => ({ size, free, layout: layoutFor(size, BAR, free), where: `${size.width}x${size.height} ${free ? "easy" : "medium"}` })));

const apart = (a: Rect, b: Rect) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe("the screen", () => {
  it("holds everything below the bar, and nothing lies on anything else", () => {
    for (const { size, layout: { map, words, nest, hint }, where } of all) {
      for (const box of [map, words, hint, ...(nest ? [nest] : [])]) {
        expect(box.x, where).toBeGreaterThanOrEqual(0);
        expect(box.y, where).toBeGreaterThanOrEqual(BAR);
        expect(box.x + box.w, where).toBeLessThanOrEqual(size.width);
        expect(box.y + box.h, where).toBeLessThanOrEqual(size.height);
      }
      expect(apart(words, map), where).toBe(true);
      if (nest) { expect(apart(words, nest), where).toBe(true); expect(apart(nest, map), where).toBe(true); }
      expect(apart(hint, words), where).toBe(true);
      expect(apart(hint, buttonsOf({ map })), where).toBe(true);
    }
  });

  it("belongs to the map before anything else", () => {
    for (const { size, layout: { map, words }, where } of all) {
      expect((map.w * map.h) / (size.width * (size.height - BAR)), where).toBeGreaterThan(0.5);
      expect(words.w, where).toBeGreaterThanOrEqual(170);
    }
  });

  it("puts the map on the left of a phone held sideways", () => {
    for (const free of [true, false]) {
      const { place, low, map, words, dock } = layoutFor({ width: 844, height: 390 }, BAR, free);
      expect({ place, low, dock }).toEqual({ place: "beside", low: true, dock: "column" });
      expect(map.x).toBe(0);
      expect(words.x).toBeGreaterThanOrEqual(map.w);
    }
  });

  it("leaves a part of the map free when the answer opens", () => {
    for (const { layout, where } of all) {
      const free = clearOf(layout, DOCK);
      expect(free.h, where).toBeGreaterThanOrEqual(90);
      expect(free.w, where).toBeGreaterThanOrEqual(280);
      expect(apart(free, layout.map), where).toBe(false);
    }
  });
});
