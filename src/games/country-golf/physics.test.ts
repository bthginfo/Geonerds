import { describe, expect, it } from "vitest";
import {
  BALL_R, CUP_R, MAX_RANGE, MAX_STEPS, WATER, advance, buildCourse, decodeHeights, decodeRing, encodeHeights, encodeRing, groundAt, heightAt, roll, strike, type Course, type CourseFile,
} from "./physics";
import { testCourse } from "./test-course";

const flat = () => 0;
/** Reproducible "random" numbers. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe("file format", () => {
  it("keeps outlines to a quarter of a unit", () => {
    const ring = [12.25, 3, 14, 2.75, 60.5, 80, -30, 250.25, 900, 1.5];
    expect([...decodeRing(encodeRing(ring))]).toEqual(ring);
  });

  it("keeps heights, and gives unknown cells away", () => {
    const w = 23, h = 17, random = dice(5), bytes = Uint8Array.from({ length: w * h }, (_, i) => (i % 11 === 0 ? Math.floor(random() * 256) : 100 + (i % 7))), known = Uint8Array.from(bytes, (_, i) => (i % w < 18 ? 1 : 0));
    const metres = decodeHeights(encodeHeights(bytes, known, w, h), w, h, 5000);
    for (let i = 0; i < bytes.length; i++) if (known[i]) expect(metres[i]).toBeCloseTo((bytes[i] / 255) ** 2 * 5000, 1);
  });
});

describe("the ball", () => {
  it("rolls as far as asked on flat ground and rests", () => {
    const course = testCourse({ height: flat, fence: true, size: 400 });
    for (const range of [10, 40, 90, MAX_RANGE]) {
      const end = roll(course, strike({ x: 100, y: 200 }, 1, 0, range), null);
      expect(end.end).toBe("rest");
      expect(end.y).toBeCloseTo(200, 6);
      expect(Math.abs(end.x - 100 - range)).toBeLessThan(1.5);
    }
    // More than a full stroke is not to be had.
    expect(roll(course, strike({ x: 100, y: 200 }, 1, 0, 900), null).x).toBeCloseTo(roll(course, strike({ x: 100, y: 200 }, 1, 0, MAX_RANGE), null).x, 9);
  });

  it("comes to rest on any slope, and is pulled downhill", () => {
    for (const steep of [2, 10, 40, 400]) {
      const course = testCourse({ height: (x) => x * steep, fence: true, size: 400 }), random = dice(steep);
      for (let i = 0; i < 60; i++) {
        const a = random() * 6.283, end = roll(course, strike({ x: 200, y: 200 }, Math.cos(a), Math.sin(a), random() * MAX_RANGE), null);
        expect(end.end).toBe("rest");
        expect(end.steps).toBeLessThan(MAX_STEPS);
      }
      // A stroke along the slope drifts to the low side, which is on the left here.
      const across = roll(course, strike({ x: 200, y: 200 }, 0, 1, 100), null);
      expect(across.x).toBeLessThan(steep >= 10 ? 190 : 200);
    }
  });

  it("does not move by itself, not even on a mountain", () => {
    const course = testCourse({ height: (x) => x * 200, fence: true, size: 200 }), ball = { x: 100, y: 100, vx: 0, vy: 0 };
    expect(advance(course, ball, null)).toBe("rest");
    expect(ball).toEqual({ x: 100, y: 100, vx: 0, vy: 0 });
  });

  it("stays on flat land where the plains are nearly flat", () => {
    const course = testCourse({ height: (x, y) => 30 + 20 * Math.sin(x / 30) * Math.cos(y / 40), fence: true, size: 400 }), end = roll(course, strike({ x: 100, y: 200 }, 1, 0, 120), null);
    expect(Math.hypot(end.x - 220, end.y - 200)).toBeLessThan(2.5);
  });

  it("never gets through a fence", () => {
    // A square with a thin spike pointing inwards: the sharpest corner a border can have.
    const course = testCourse({ height: (x, y) => (x + y) * 3, fence: true, size: 160, spike: true }), random = dice(77);
    let bounces = 0;
    for (let i = 0; i < 1500; i++) {
      const start = { x: 40 + random() * 30, y: 40 + random() * 120 }, a = random() * 6.283, ball = strike(start, Math.cos(a), Math.sin(a), 60 + random() * 70);
      for (let step = 0; step < MAX_STEPS; step++) {
        const result = advance(course, ball, null);
        if (result === "bounce") bounces++;
        expect(result).not.toBe("water");
        if (result === "rest") break;
      }
      expect(groundAt(course, ball.x, ball.y)).not.toBe(WATER);
    }
    expect(bounces).toBeGreaterThan(500);
  });

  it("keeps its distance from the fence it hits", () => {
    const course = testCourse({ height: flat, fence: true, size: 200 }), ball = strike({ x: 100, y: 100 }, 1, 0.3, MAX_RANGE), margin = course.view[2];
    for (let step = 0; step < MAX_STEPS; step++) { if (advance(course, ball, null) === "rest") break; expect(ball.x).toBeLessThanOrEqual(margin - BALL_R + 1e-6); }
  });

  it("splashes into the sea and slows down on the beach", () => {
    const sea = testCourse({ height: flat, fence: false, size: 200 }), land = testCourse({ height: flat, fence: true, size: 200 });
    expect(roll(sea, strike({ x: 100, y: 100 }, 1, 0, MAX_RANGE), null).end).toBe("water");
    // Just enough to reach the shore on grass is not enough through the sand.
    const reach = sea.view[2] - 100 + 1;
    expect(roll(sea, strike({ x: 100, y: 100 }, 1, 0, reach), null).end).toBe("rest");
    expect(roll(land, strike({ x: 100, y: 100 }, 1, 0, reach - 12), null).end).toBe("rest");
  });

  it("drops into the cup unless it is too fast", () => {
    const course = testCourse({ height: flat, fence: true, size: 400 }), cup = { x: 200, y: 200 };
    expect(roll(course, strike({ x: 120, y: 200 }, 1, 0, 80), cup).end).toBe("cup");
    expect(roll(course, strike({ x: 120, y: 200 }, 1, 0, 95), cup).end).toBe("cup");
    expect(roll(course, strike({ x: 120, y: 200 }, 1, 0, MAX_RANGE), cup).end).toBe("rest");
    expect(roll(course, strike({ x: 120, y: 200 + CUP_R + 2 }, 1, 0, 80), cup).end).toBe("rest");
  });

  it("does the same every time", () => {
    const course = testCourse({ height: (x, y) => x * 9 + 200 * Math.sin(y / 25), fence: true, size: 300 }), shot = strike({ x: 90, y: 150 }, 0.8, -0.6, 118.25);
    expect(roll(course, shot, null, { every: 5 })).toEqual(roll(course, shot, null, { every: 5 }));
  });
});

describe("the ground", () => {
  it("reads heights between the nodes", () => {
    const course: Course = testCourse({ height: (x) => x * 10, fence: true, size: 200 });
    expect(Math.abs(heightAt(course, 101, 100) - 1010)).toBeLessThan(14);
  });

  it("has sand only along the shore", () => {
    const file: CourseFile = testCourse.file({ height: flat, fence: false, size: 200 }), course = buildCourse(file), [left] = course.view;
    expect(groundAt(course, left + 2, 100)).toBe(2);
    expect(groundAt(course, left + 12, 100)).toBe(1);
    expect(groundAt(course, left - 2, 100)).toBe(WATER);
  });
});
