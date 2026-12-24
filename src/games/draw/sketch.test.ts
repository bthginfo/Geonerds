import { describe, expect, it } from "vitest";
import type { Point } from "@/lib/draw-score";
import { addStroke, BLANK, boxOf, fitOnto, lengthOf, paperScale, partsOf, penPath, remarkOn, resample, type Sketch } from "./sketch";

const line = (...points: Point[]) => resample(points, 3);
const areaOf = (points: readonly Point[]) => Math.abs(points.reduce((sum, [x, y], i) => { const [px, py] = points.at(i - 1)!; return sum + px * y - x * py; }, 0) / 2);
const draw = (...strokes: Point[][]) => strokes.reduce<Sketch>((sketch, stroke) => addStroke(sketch, stroke), BLANK);
const A: Point = [60, 60], B: Point = [260, 60], C: Point = [260, 260], D: Point = [60, 260];

describe("drawing a line in strokes", () => {
  it("spaces the points evenly and keeps both ends", () => {
    const points = resample([[0, 0], [10, 0], [10, 30]], 4);
    expect(points[0]).toEqual([0, 0]);
    expect(points.at(-1)).toEqual([10, 30]);
    for (let i = 1; i < points.length - 1; i++) expect(Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])).toBeLessThanOrEqual(4.01);
  });

  it("closes a loop, also when the end runs past the beginning", () => {
    expect(draw(line(A, B, C, D, [60, 70])).closed).toBe(true);
    const past = draw(line(A, B, C, D, [62, 40]));
    expect(past.closed).toBe(true);
    expect(areaOf(past.points)).toBeCloseTo(40000, -3);
    expect(boxOf(past.points)[0][1]).toBeGreaterThan(50);
    expect(draw(line(A, B, C)).closed).toBe(false);
    expect(draw(line([100, 100], [104, 104], [100, 100])).closed).toBe(false);
  });

  it("joins the four sides of a square in any order and direction", () => {
    const sides = [line(A, B), line(B, C), line(C, D), line(D, A)];
    for (const order of [[0, 1, 2, 3], [0, 2, 1, 3], [3, 1, 0, 2], [2, 0, 3, 1]]) for (let flips = 0; flips < 16; flips++) {
      const sketch = draw(...order.map((side, i) => ((flips >> i) & 1 ? [...sides[side]].reverse() : sides[side])));
      expect(sketch.closed, `${order} ${flips}`).toBe(true);
      expect(areaOf(sketch.points) / 40000, `${order} ${flips}`).toBeGreaterThan(0.95);
    }
  });

  it("does not take the far side of a narrow country for a correction", () => {
    const west = line([100, 20], [95, 180], [100, 340]), east = line([116, 340], [111, 180], [116, 20]);
    const sketch = draw(west, east);
    expect(sketch.closed).toBe(true);
    expect(areaOf(sketch.points)).toBeGreaterThan(4300);
    expect(areaOf(draw(west, line([116, 338], [111, 180]), line([111, 176], [116, 22])).points)).toBeGreaterThan(4300);
  });

  it("opens a half finished narrow country again when the line goes on", () => {
    const south = line([100, 180], [108, 340], [116, 180]);
    expect(draw(south).closed).toBe(true);
    for (const north of [[line([100, 180], [108, 20], [116, 180])], [line([116, 180], [108, 20], [100, 180])], [line([100, 178], [106, 20]), line([116, 178], [108, 20])]]) {
      const whole = draw(south, ...north), [[, top], [, bottom]] = boxOf(whole.points);
      expect(whole.closed).toBe(true);
      expect(bottom - top).toBeGreaterThan(312);
    }
  });

  it("corrects a part that is drawn over", () => {
    const square = draw(line(A, B, C, D, A));
    const bulge = addStroke(square, line([255, 100], [330, 160], [262, 220]));
    expect(bulge.closed).toBe(true);
    expect(areaOf(bulge.points)).toBeGreaterThan(43000);
    expect(boxOf(bulge.points)[1][0]).toBeGreaterThan(320);
    // The same, drawn the other way round.
    expect(areaOf(addStroke(square, line([262, 220], [330, 160], [255, 100])).points)).toBeCloseTo(areaOf(bulge.points), -3);
    const open = draw(line(A, B, C, D));
    expect(boxOf(addStroke(open, line([255, 100], [330, 160], [262, 220])).points)[1][0]).toBeGreaterThan(320);
  });

  it("ignores a scribble next to a finished shape and starts over with a new one", () => {
    const square = draw(line(A, B, C, D, A));
    expect(addStroke(square, line([140, 140], [170, 170], [150, 180]))).toEqual({ points: square.points, closed: true });
    const small = addStroke(square, line([110, 110], [210, 110], [210, 210], [110, 210], [110, 112]));
    expect(small.closed).toBe(true);
    expect(areaOf(small.points)).toBeCloseTo(10000, -3);
    // A long line that is no outline of its own never throws the shape away.
    const [[left], [right]] = boxOf(addStroke(square, line([300, 20], [300, 340], [340, 340])).points);
    expect([left, right]).toEqual([60, 340]);
  });

  it("shows the strokes of an open line and the bridges between them", () => {
    const { strokes, bridges } = partsOf(draw(line(A, B), line([260, 120], C, D)).points);
    expect(strokes).toHaveLength(2);
    expect(bridges).toHaveLength(2);
    expect(penPath(strokes[0])).toMatch(/^M[\d.,-]+Q.*Z$/);
  });
});

describe("comparing with the map", () => {
  const country: Point[] = [[100, 60], [220, 60], [220, 300], [100, 300]];
  const cut = (...points: Point[]) => resample([...points, points[0]], 3);

  it("lays the sketch over the country whatever its size and place", () => {
    const { scale, x, y } = fitOnto(boxOf(country), [[10, 10], [70, 130]]);
    expect(scale).toBe(2);
    expect([10 * scale + x, 10 * scale + y]).toEqual([100, 60]);
    expect([70 * scale + x, 130 * scale + y]).toEqual([220, 300]);
  });

  it("says what was off", () => {
    expect(remarkOn(country, cut([10, 10], [70, 10], [70, 130], [10, 130]))).toEqual({});
    expect(remarkOn(country, cut([10, 10], [50, 10], [50, 130], [10, 130]))).toEqual({ shape: "narrow" });
    expect(remarkOn(country, cut([10, 10], [110, 10], [110, 130], [10, 130]))).toEqual({ shape: "wide" });
    // North-eastern corner cut off.
    expect(remarkOn(country, cut([10, 10], [40, 10], [40, 50], [70, 50], [70, 130], [10, 130]))).toEqual({ missing: 1 });
    // The country narrows to the south, the sketch does not.
    const wedge: Point[] = [[100, 60], [220, 60], [220, 180], [150, 300], [100, 300]];
    expect(remarkOn(wedge, cut([10, 10], [70, 10], [70, 130], [10, 130]))).toEqual({ extra: 3 });
  });

  it("chooses squares of a round number of kilometres", () => {
    for (const kmPerUnit of [0.04, 0.29, 1.3, 3.04, 5.2, 13.5, 21.4]) {
      const { km, size } = paperScale(kmPerUnit);
      expect(size).toBeLessThanOrEqual(78);
      expect(size).toBeGreaterThan(km === 1 ? 20 : 28);
      expect(size * kmPerUnit).toBeCloseTo(km);
    }
  });

  it("measures lines", () => expect(lengthOf([[0, 0], [3, 4], [3, 10]])).toBe(11));
});
