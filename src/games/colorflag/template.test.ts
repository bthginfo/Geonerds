import { describe, expect, it } from "vitest";
import colorFlags from "@/data/color-flags.json";
import ratios from "@/data/flag-ratios.json";
import { withViewBox } from "./template";

describe("Colour the Flag drawings", () => {
  it("gives every flag a viewBox with its true proportions, so it scales instead of being cropped", () => {
    for (const flag of colorFlags) {
      const root = /<svg\b[^>]*>/i.exec(withViewBox(flag.template))![0];
      const box = /viewBox="([^"]+)"/i.exec(root)?.[1].trim().split(/[\s,]+/).map(Number);
      expect(box, flag.code).toHaveLength(4);
      if (/preserveAspectRatio="none"/.test(root)) continue; // Qatar stretches; the game sets the ratio in CSS.
      expect(Math.abs(box![2] / box![3] / (ratios as Record<string, number>)[flag.code] - 1), flag.code).toBeLessThan(0.02);
    }
  });

  it("leaves drawings that already have one alone", () => {
    const template = '<svg viewBox="0 0 3 2" width="900" height="600"><path/></svg>';
    expect(withViewBox(template)).toBe(template);
    expect(withViewBox('<svg width="900" height="600"><path/></svg>')).toBe('<svg viewBox="0 0 900 600" width="900" height="600"><path/></svg>');
  });
});
