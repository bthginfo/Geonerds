import { afterEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "@/games/registry";
import { messages } from "./messages";
import { germanTitle, LANGUAGE_SCRIPT, startLocale } from "./first-paint";

/** Runs the start script like a browser would and tells whether the page waits for German. */
function waits(path: string, language: string, settings: string | null) {
  const root = { dataset: {} as Record<string, string> };
  vi.stubGlobal("location", { pathname: path });
  vi.stubGlobal("navigator", { language });
  vi.stubGlobal("localStorage", { getItem: () => settings });
  vi.stubGlobal("document", { documentElement: root });
  (0, eval)(LANGUAGE_SCRIPT);
  return "wait" in root.dataset;
}
const chose = (locale: string) => JSON.stringify({ state: { locale }, version: 0 });

describe("language of the first visit", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("follows the browser once and the visitor from then on", () => {
    expect(startLocale(null, "de-AT")).toBe("de");
    expect(startLocale(null, "de")).toBe("de");
    expect(startLocale(null, "en-GB")).toBe("en");
    expect(startLocale(null, "den")).toBe("en");
    expect(startLocale(null, undefined)).toBe("en");
    expect(startLocale(chose("en"), "de-DE")).toBe("en");
    expect(startLocale(chose("de"), "en-US")).toBe("de");
    expect(startLocale("broken", "de-DE")).toBe("de");
  });

  it("holds the page back only for readers of German on pages sent in English", () => {
    expect(waits("/daily", "de-DE", null)).toBe(true);
    expect(waits("/daily", "en-US", chose("de"))).toBe(true);
    expect(waits("/daily", "de-DE", chose("en"))).toBe(false);
    expect(waits("/daily", "en-US", null)).toBe(false);
    expect(waits("/de", "de-DE", null)).toBe(false);
    expect(waits("/de/play/flags", "de-DE", chose("de"))).toBe(false);
    expect(waits("/daily", "de-DE", "broken")).toBe(false);
  });

  it("has a German tab title for every game and section", () => {
    const name = (id: string) => (messages.de as Record<string, string>)[`games.${id}.name`] ?? null;
    for (const game of GAMES) expect(germanTitle(`/play/${game.id}`, name), game.id).toMatch(/. · GeoNerds$/);
    expect(germanTitle("/play/nope", name)).toBeNull();
    expect(germanTitle("/u/somebody", name)).toBeNull();
    expect(germanTitle("/daily", name)).toBe("Tägliche Challenge · GeoNerds");
  });
});
