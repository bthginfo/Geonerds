import { describe, expect, it } from "vitest";
import { tweenAt } from "./utils";

describe("tweenAt", () => {
  it("runs from 0 to 1 and stays there", () => {
    expect([1000, 1210, 1420, 5000].map((now) => tweenAt(now, 1000, 420))).toEqual([0, 0.5, 1, 1]);
  });

  it("does not fall below 0 when the frame began before the animation", () => {
    expect(tweenAt(988, 1000, 420)).toBe(0);
  });
});
