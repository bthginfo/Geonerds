import { describe, expect, it } from "vitest";
import { getGame } from "@/games/registry";
import { cleanSetup, defaultSetup } from "./setup-memory";

const flags = getGame("flags")!, groups = getGame("geo-groups")!, higher = getGame("higher-lower")!;

describe("remembered game settings", () => {
  it("keeps choices the game offers", () => {
    const saved = { difficulty: "hard", mode: "type", roundCount: 25, timed: true, variant: "Asia" };
    expect(cleanSetup(flags, saved)).toEqual(saved);
  });
  it("replaces anything unknown with the default", () => {
    expect(cleanSetup(flags, { difficulty: "insane", mode: "sing", roundCount: 7, timed: "yes", variant: "Mars" })).toEqual(defaultSetup(flags));
    for (const junk of [null, undefined, 3, "x", []]) expect(cleanSetup(flags, junk)).toEqual(defaultSetup(flags));
  });
  it("always starts daily puzzles with the daily board", () => {
    expect(cleanSetup(groups, { difficulty: "easy", variant: "endless" })).toMatchObject({ difficulty: "easy", variant: "daily" });
  });
  it("does not carry settings into games without them", () => {
    expect(cleanSetup(higher, { difficulty: "hard", timed: true, roundCount: 50 })).toEqual(defaultSetup(higher));
  });
});
