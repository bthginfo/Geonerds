import { describe, expect, it } from "vitest";
import { categoryOf, festiveCategory, GAME_CATEGORIES, getGameCategories, isListed, SEASON_CATEGORIES } from "./categories";
import { GAMES, PERMANENT_GAMES } from "./registry";
import { isFeaturedGame } from "./featured";
import { SEASONS } from "@/lib/season";

describe("themed game catalog", () => {
  const ids = GAME_CATEGORIES.flatMap((category) => category.games);
  it("lists every registered game exactly once", () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(PERMANENT_GAMES.map((game) => game.id).sort());
  });
  it("adds seasonal games on top only while their season runs", () => {
    const now = Date.parse("2026-12-25T12:00:00Z");
    for (const season of SEASONS) {
      const guests = GAMES.filter((game) => game.season === season).map((game) => game.id);
      expect(guests.length, season).toBeGreaterThan(0);
      expect(SEASON_CATEGORIES[season].games).toEqual(guests);
      const live = getGameCategories(now, GAMES, [season]);
      expect(live[0]).toBe(SEASON_CATEGORIES[season]);
      expect(live.slice(1)).toEqual(getGameCategories(now));
      expect(getGameCategories(now).flatMap((group) => group.games)).not.toContain(guests[0]);
      expect(categoryOf(guests[0])).toBe(SEASON_CATEGORIES[season]);
    }
  });
  it("puts the games of several festivals on one shelf, in the order of the festivals", () => {
    const shelf = festiveCategory(["valentine", "ramadan", "lunar"])!;
    expect(shelf.games).toEqual(["halfway-hearts", "sunset-lanterns", "journey-home"]);
    expect(shelf.description).toEqual({ de: "Valentinstag, Ramadan und Mondneujahr.", en: "Valentine’s Day, Ramadan and Lunar New Year." });
    expect(getGameCategories(null, GAMES, ["valentine", "ramadan", "lunar"]).filter((group) => group.id === "season")).toHaveLength(1);
    expect(festiveCategory([])).toBeNull();
    expect(GAMES.filter((game) => isListed(game, []))).toEqual(PERMANENT_GAMES);
    expect(GAMES.filter((game) => isListed(game, ["holi"])).map((game) => game.id)).toContain("powder-planet");
  });
  it("keeps Flag Quiz first and Grid/Minesweeper together in the middle", () => {
    expect(ids[0]).toBe("flags");
    expect(GAME_CATEGORIES.find((category) => category.id === "flags")?.games[0]).toBe("flags");
    expect(ids.indexOf("grid")).toBeGreaterThan(8);
    expect(ids.indexOf("grid")).toBeLessThan(ids.length * 0.8);
    expect(ids.indexOf("minesweeper")).toBe(ids.indexOf("grid") + 1);
  });
  it("has useful localized headings for all five permanent categories", () => {
    expect(GAME_CATEGORIES).toHaveLength(5);
    for (const category of GAME_CATEGORIES) {
      expect(category.name.de.length).toBeGreaterThan(5);
      expect(category.name.en.length).toBeGreaterThan(5);
    }
  });

  it.each([
    ["before publication", Date.parse("2026-10-06T18:55:45Z"), false],
    ["at publication", Date.parse("2026-10-06T18:55:46Z"), true],
    ["just before expiry", Date.parse("2026-11-06T18:55:45Z"), true],
    ["at expiry", Date.parse("2026-11-06T18:55:46Z"), false],
    ["after expiry", Date.parse("2027-01-01T00:00:00Z"), false],
    ["during server rendering", null, false],
  ])("lists every game once %s, in the right category", (_label, now, featured) => {
    const categories = getGameCategories(now);
    const visible = categories.flatMap((group) => group.games);
    expect([...visible].sort()).toEqual([...ids].sort());
    expect(new Set(visible).size).toBe(visible.length);
    expect(categories.some((group) => group.id === "new")).toBe(GAMES.some((game) => isFeaturedGame(game, now)));
    expect(categories.find((group) => group.games.includes("adastra"))?.id).toBe(featured ? "new" : "maps");
    expect(categories.find((group) => group.id === "flags")?.games[0]).toBe("flags");
    expect(visible.indexOf("grid")).toBeGreaterThan(4);
    expect(visible.indexOf("minesweeper")).toBe(visible.indexOf("grid") + 1);
  });

  it("features multiple games independently without mutating permanent categories", () => {
    const registry = GAMES.map((game) => ({
      ...game,
      featuredSince: game.id === "flag-pie" ? "2026-11-01T00:00:00Z" : game.featuredSince,
    }));
    const before = GAME_CATEGORIES.map((group) => ({ ...group, games: [...group.games] }));
    const now = Date.parse("2026-11-06T18:55:46Z");
    const categories = getGameCategories(now, registry);
    expect(categories[0].id).toBe("new");
    expect(categories[0].games).toEqual(["flag-pie", "atlas-match"]);
    expect(categories.find((group) => group.id === "maps")?.games).toContain("adastra");
    expect(categories.find((group) => group.id === "flags")?.games).not.toContain("flag-pie");
    expect(categories.flatMap((group) => group.games).sort()).toEqual([...ids].sort());
    expect(GAME_CATEGORIES).toEqual(before);
  });

  it("features the five November-26 games for one calendar month, then restores their category", () => {
    const ids = ["geo-groups", "letter-atlas", "place-trails", "geo-brackets", "atlas-blast"];
    const launched = getGameCategories(Date.parse("2026-11-26T12:00:00Z"));
    expect(launched[0].id).toBe("new");
    expect(launched[0].games).toEqual(ids);
    // The latest arrivals lead.
    expect(getGameCategories(Date.parse("2026-12-26T00:00:00Z"))[0].games.slice(0, 2)).toEqual(["country-golf", "balloon-voyage"]);
    const expired = getGameCategories(Date.parse("2027-02-01T00:00:00Z"));
    expect(expired.some((category) => category.id === "new")).toBe(false);
    for (const id of ids) {
      expect(expired.find((category) => category.games.some((entry) => entry === id))?.id).toBe(GAME_CATEGORIES.find((category) => category.games.some((entry) => entry === id))?.id);
    }
    expect(expired.find((category) => category.id === "puzzles")?.games).toEqual(["geo-groups", "letter-atlas", "place-trails", "geo-brackets", "rare-finds"]);
  });

  it("keeps missing or invalid feature dates in their permanent category", () => {
    const registry = GAMES.map((game, index) => ({ id: game.id, featuredSince: index % 2 ? "invalid" : undefined }));
    expect(getGameCategories(Date.parse("2026-10-12T00:00:00Z"), registry)).toEqual(GAME_CATEGORIES);
  });
});
