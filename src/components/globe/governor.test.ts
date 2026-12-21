import { describe, expect, it } from "vitest";
import { FrameGovernor } from "./governor";

/** Runs `seconds` of frames whose duration depends on the current resolution. */
function run(governor: FrameGovernor, seconds: number, frame: (ratio: number) => number) {
  for (let t = 0; t < seconds;) { const dt = frame(governor.ratio); governor.push(dt); t += dt; }
  return governor.ratio;
}

describe("frame governor", () => {
  it("keeps full resolution on a fast device", () => {
    expect(run(new FrameGovernor(2), 20, () => 1 / 60)).toBe(2);
  });
  it("lowers it until a slow graphics chip is smooth", () => {
    const cost = (ratio: number) => Math.max(1 / 60, 0.02 * ratio * ratio);
    const ratio = run(new FrameGovernor(2), 12, cost);
    expect(cost(ratio)).toBeLessThanOrEqual(1 / 40);
    expect(ratio).toBeGreaterThan(0.7);
  });
  it("never goes below the floor", () => {
    expect(run(new FrameGovernor(2), 30, (ratio) => 0.05 + 0.1 * ratio)).toBeGreaterThanOrEqual(0.6);
  });
  it("returns to a sharp picture under a 30 fps battery-saver cap", () => {
    expect(run(new FrameGovernor(2), 20, () => 1 / 30)).toBe(2);
  });
  it("also helps when the display only shows whole refresh steps", () => {
    const vsync = (ratio: number) => Math.ceil((0.006 * ratio * ratio) * 60 - 1e-9) / 60;
    const ratio = run(new FrameGovernor(2), 12, vsync);
    expect(vsync(ratio)).toBeCloseTo(1 / 60);
  });
  it("takes a step back that did not help", () => {
    let n = 0;
    expect(run(new FrameGovernor(2), 20, () => (n++ % 3 ? 0.036 : 0.044))).toBe(2);
  });
  it("ignores pauses such as a hidden tab", () => {
    const governor = new FrameGovernor(2);
    for (let i = 0; i < 50; i++) expect(governor.push(3)).toBe(false);
    expect(governor.ratio).toBe(2);
  });
});
