import { afterEach, describe, expect, it, vi } from "vitest";
import { KNOWN_GAME_SCRIPT, playedBefore } from "./known-game";

const RUNS = JSON.stringify([{ gameId: "flags", score: 100, id: "a" }, { gameId: "map-click", score: 50, id: "b" }]);

/** Runs the script like a browser would before it paints the page. */
function hidesIntroduction(path: string, scores: string | null) {
  const root = { dataset: {} as Record<string, string> };
  vi.stubGlobal("location", { pathname: path });
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === "geonerds-scores" ? scores : null) });
  vi.stubGlobal("document", { documentElement: root });
  (0, eval)(KNOWN_GAME_SCRIPT);
  return "known" in root.dataset;
}

describe("a game somebody knows already", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("comes without its introduction, in both languages", () => {
    expect(hidesIntroduction("/play/flags", RUNS)).toBe(true);
    expect(hidesIntroduction("/de/play/map-click", RUNS)).toBe(true);
  });

  it("is introduced to everybody else", () => {
    expect(hidesIntroduction("/play/capitals", RUNS)).toBe(false);
    expect(hidesIntroduction("/play/flag-pie", RUNS)).toBe(false);
    expect(hidesIntroduction("/play/map", RUNS)).toBe(false);
    expect(hidesIntroduction("/play/flags", null)).toBe(false);
    expect(hidesIntroduction("/", RUNS)).toBe(false);
  });

  it("is told by the same runs once the page is alive", () => {
    vi.stubGlobal("localStorage", { getItem: () => RUNS });
    expect(playedBefore("flags")).toBe(true);
    expect(playedBefore("capitals")).toBe(false);
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); } });
    expect(playedBefore("flags")).toBe(false);
  });
});
