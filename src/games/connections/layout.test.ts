import { describe, expect, it } from "vitest";
import { chainLayout } from "./layout";

describe("chain layout", () => {
  it.each([[358, 300], [358, 190], [288, 220], [540, 480], [700, 300]])("keeps %i×%i stations and badges inside and apart", (width, height) => {
    for (const stations of [5, 6, 7]) {
      const { points, links, flag } = chainLayout(stations, width, height);
      expect(points).toHaveLength(stations);
      expect(links).toHaveLength(stations - 1);
      for (const { x, y } of points) {
        expect(x - flag.width / 2).toBeGreaterThanOrEqual(0); expect(x + flag.width / 2).toBeLessThanOrEqual(width);
        expect(y - flag.height / 2).toBeGreaterThanOrEqual(0); expect(y + flag.height / 2 + 18).toBeLessThanOrEqual(height);
      }
      for (const { at } of links) { expect(at.x).toBeGreaterThanOrEqual(15); expect(at.x).toBeLessThanOrEqual(width - 15); }
      points.forEach((a, i) => points.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= flag.width || Math.abs(a.y - b.y) >= flag.height + 12, `${stations} on ${width}x${height}`).toBe(true)));
    }
  });
});
