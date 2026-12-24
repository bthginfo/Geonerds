import { describe, expect, it } from "vitest";
import { isGameScreen } from "./game-path";

describe("isGameScreen", () => {
  it("gives games the whole screen, but not the pages around them", () => {
    expect(isGameScreen("/play/flags")).toBe(true);
    expect(isGameScreen("/play/country-golf")).toBe(true);
    expect(isGameScreen("/")).toBe(false);
    expect(isGameScreen("/how-to")).toBe(false);
  });

  it("keeps header and footer on the page of a retired game", () => {
    expect(isGameScreen("/play/trivia")).toBe(false);
  });
});
