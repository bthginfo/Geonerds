import { describe, expect, it } from "vitest";
import { PLACES, placesForDifficulty } from "./places";

describe("places per difficulty", () => {
  it("keeps obscure targets out of Easy and Medium", () => {
    const names = (difficulty: "easy" | "medium" | "hard") => placesForDifficulty(difficulty).map((place) => place.en);
    expect(names("easy")).toContain("Eiffel Tower");
    expect(names("easy")).not.toContain("Marrakesh");
    expect(names("medium")).toContain("Marrakesh");
    for (const name of ["Levuka", "Cidade Velha", "Mount Taranaki"]) {
      expect(names("medium")).not.toContain(name);
      expect(names("hard")).toContain(name);
    }
    expect(names("hard")).toHaveLength(PLACES.length);
    expect(names("easy").length).toBeGreaterThan(50);
  });
});
