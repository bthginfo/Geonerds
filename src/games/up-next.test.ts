import { describe, expect, it } from "vitest";
import { GAMES, PERMANENT_GAMES } from "./registry";
import { categoryOf } from "./categories";
import { upNext } from "./up-next";

const ids = (...args: Parameters<typeof upNext>) => upNext(...args).map((game) => game.id as string);

describe("up next", () => {
  it("offers three different games after every game, all year round", () => {
    for (const game of GAMES) for (const turn of [0, 1, 7, 1_830_000_123]) for (const festivals of [[], ["advent"], ["advent", "holiday"], ["ramadan", "lunar", "valentine"]] as const) {
      const next = ids(game.id, turn, festivals);
      expect(new Set(next).size, `${game.id} ${turn}`).toBe(3);
      expect(next).not.toContain(game.id);
    }
  });
  it("stays in the theme with two of three", () => {
    for (const game of PERMANENT_GAMES) { const theme = categoryOf(game.id)!.games as string[]; if (theme.length > 2) expect(ids(game.id, 5, []).filter((id) => theme.includes(id)), game.id).toHaveLength(2); }
  });
  it("offers the games of running festivals after a festive game, and none out of season", () => {
    expect(ids("advent-calendar", 0, ["advent", "holiday"]).slice(0, 2).sort()).toEqual(["advent-doors", "sleigh-drop"]);
    const seasonal = new Set(GAMES.filter((game) => game.season).map((game) => game.id as string));
    for (const id of ["sleigh-drop", "advent-calendar", "flags"]) expect(ids(id, 3, []).some((next) => seasonal.has(next)), id).toBe(false);
  });
});
