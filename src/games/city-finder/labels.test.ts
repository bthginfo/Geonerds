import { describe, expect, it } from "vitest";
import { alongLine, overlap, placeLabels, placeSign, type LabelWish } from "./labels";

const bounds = { x: 0, y: 0, w: 300, h: 300 };
const wish = (key: string, x: number, y: number, w = 60): LabelWish => ({ key, x, y, w, h: 14, gap: 7 });

describe("names on the map", () => {
  it("writes a name to the right of its dot, or to the left at the edge", () => {
    const placed = placeLabels([wish("a", 100, 100), wish("b", 280, 200)], bounds);
    expect(placed.get("a")!.x).toBe(107);
    expect(placed.get("b")!.x).toBe(280 - 7 - 60);
  });

  it("keeps off a line where another side is free, and stays when none is", () => {
    const line = alongLine([100, 100], [200, 100]);
    const box = placeLabels([wish("a", 100, 100)], bounds, [], line).get("a")!;
    expect(line.some((piece) => overlap(box, piece))).toBe(false);
    const everywhere = [...line, ...alongLine([100, 100], [20, 100]), ...alongLine([100, 100], [100, 20]), ...alongLine([100, 100], [100, 200])];
    expect(placeLabels([wish("a", 100, 100)], bounds, [], everywhere).get("a")!.x).toBe(107);
  });

  it("moves the sign along the edge instead of putting it on the measuring line", () => {
    const line = alongLine([20, 100], [200, 110]);
    const sign = placeSign({ ...wish("target", 20, 100, 100), h: 25, gap: 12 }, bounds, [], line);
    expect(sign.x).toBe(0);
    expect(sign.y).toBe(100 - 12 - 25);
    expect(line.some((piece) => overlap(sign, piece))).toBe(false);
  });

  it("never lets names cover each other, a dot or what is already there", () => {
    const wishes = Array.from({ length: 40 }, (_, i) => wish(`c${i}`, 20 + (i * 47) % 260, 20 + (i * 83) % 260));
    const sign = { x: 100, y: 100, w: 90, h: 30 };
    const placed = placeLabels(wishes, bounds, [sign]);
    const boxes = [...placed.values()];
    expect(boxes.length).toBeGreaterThan(5);
    boxes.forEach((box, i) => {
      expect(overlap(box, sign)).toBe(false);
      boxes.slice(i + 1).forEach((other) => expect(overlap(box, other)).toBe(false));
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(300);
    });
    for (const [key, box] of placed) for (const other of wishes) if (other.key !== key) expect(overlap(box, { x: other.x - 4, y: other.y - 4, w: 8, h: 8 })).toBe(false);
  });

  it("gives room to the first name when two compete", () => {
    const placed = placeLabels([wish("first", 150, 150, 200), wish("second", 150, 152, 200)], { x: 0, y: 140, w: 300, h: 24 });
    expect(placed.has("second")).toBe(false);
  });

  it("always shows the sign of the place asked for, inside the map and clear of the pin", () => {
    const pin = { x: 140, y: 120, w: 20, h: 30 };
    const box = placeSign({ ...wish("city", 150, 152, 80), h: 24, gap: 12 }, bounds, [pin]);
    expect(overlap(box, pin)).toBe(false);
    const corner = placeSign({ ...wish("city", 2, 2, 120), h: 24, gap: 12 }, bounds, []);
    expect(corner.x).toBeGreaterThanOrEqual(0);
    expect(corner.y).toBeGreaterThanOrEqual(0);
  });
});
