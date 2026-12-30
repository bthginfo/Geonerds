import { describe, expect, it } from "vitest";
import { LEVEL_HINTS } from "@/games/level-hints";
import { getGame } from "@/games/registry";
import { PLAN } from "@/games/sea-of-lights/generator";
import { DIFFICULTIES_FOR_TEST as DIFFICULTIES } from "@/games/season-test-kit";
import type { GameId, Locale } from "@/lib/types";

const entries = Object.entries(LEVEL_HINTS) as [GameId, NonNullable<(typeof LEVEL_HINTS)[GameId]>][];

describe("hints below the levels", () => {
  it("belong to games with levels and fit on one line of a phone", () => {
    for (const [id, hints] of entries) {
      expect(getGame(id)?.supportsDifficulty, id).toBe(true);
      for (const locale of ["en", "de"] as Locale[]) {
        const lines = DIFFICULTIES.map((level) => hints[locale][level]);
        expect(new Set(lines).size, `${id} ${locale}`).toBe(3);
        for (const line of lines) { expect(line.length, line).toBeLessThanOrEqual(50); expect(line, line).not.toMatch(/[.—·]$|—|·/); }
      }
    }
  });
  it("name the same numbers in both languages", () => {
    const digits = (line: string) => line.replace(",", ".").match(/\d+(\.\d)?/g) ?? [];
    for (const [id, { en, de }] of entries) for (const level of DIFFICULTIES) expect(digits(en[level]), `${id} ${level}`).toEqual(digits(de[level]));
  });
  it("tell the moves that Sea of Lights really needs", () => {
    const most = (level: keyof typeof PLAN) => Math.max(...PLAN[level].map((slot) => slot.par[1]));
    expect([most("easy"), most("medium"), most("hard")]).toEqual([3, 5, 7]);
  });
});
