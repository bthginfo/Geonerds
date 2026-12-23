import { describe, expect, it } from "vitest";
import { confusableFlags } from "@/games/flags/confusable";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { buildShow, SHOW_ROUNDS, showPoints } from "./show";

describe("flag fireworks", () => {
  it("builds fair rounds on every level", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (let seed = 0; seed < 12; seed++) {
      const show = buildShow(difficulty, String(seed));
      expect(show).toHaveLength(SHOW_ROUNDS);
      expect(new Set(show.map((r) => r.answer.cca3)).size).toBe(SHOW_ROUNDS);
      for (const rocket of show) {
        const codes = rocket.options.map((c) => c.cca3);
        expect(new Set(codes).size).toBe(4);
        expect(codes).toContain(rocket.answer.cca3);
        expect(confusableFlags(rocket.answer.cca3).some((code) => codes.includes(code))).toBe(false);
      }
    }
    expect(buildShow("easy", "x")).toEqual(buildShow("easy", "x"));
  });
  it("scores", () => {
    expect([showPoints(true, false, 0, "easy"), showPoints(true, true, 9, "hard"), showPoints(false, true, 9, "hard")]).toEqual([100, 400, 0]);
  });
});
