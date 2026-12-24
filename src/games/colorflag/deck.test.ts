import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { COUNTRIES } from "@/data/countries";
import colorFlags from "@/data/color-flags.json";
import type { Difficulty } from "@/lib/types";
import { areaOf, stencil } from "./artwork";
import { PAINT_AREAS, paintPool, paintRounds } from "./deck";
import { closeness, colorDistance, paintBox, paintFamily, paintNames } from "./palette";

const LEVELS: Difficulty[] = ["easy", "medium", "hard"];
const drawing = (code: string) => readFileSync(resolve(process.cwd(), `public/flags-true/${code}.svg`), "utf8");
const inks = (svg: string) => new Set([...svg.matchAll(/(?:fill|stroke|stop-color)\s*[:=]\s*["']?(#[\da-f]{3,6})\b/gi)].map((match) => match[1].toLowerCase()));

describe("areas to paint", () => {
  it("covers every country with two to six areas in colours its flag really has", () => {
    expect(Object.keys(PAINT_AREAS).sort()).toEqual(COUNTRIES.map((country) => country.flag).sort());
    for (const flag of colorFlags) {
      const areas = PAINT_AREAS[flag.code];
      expect(areas.length, flag.code).toBeGreaterThanOrEqual(2);
      expect(areas.length, flag.code).toBeLessThanOrEqual(6);
      const hexes = areas.flatMap((area) => [area.hex, ...area.also ?? []]);
      expect(new Set(hexes).size, flag.code).toBe(hexes.length);
      for (const hex of hexes) expect(flag.colors, `${flag.code} ${hex}`).toContain(hex);
    }
  });

  it("never asks for two areas that look alike", () => {
    for (const [code, areas] of Object.entries(PAINT_AREAS)) for (const [index, area] of areas.entries()) for (const other of areas.slice(index + 1)) expect(colorDistance(area.hex, other.hex), code).toBeGreaterThan(0.12);
  });

  it("cuts one stencil per area out of the real drawing, with nothing but black and white left", () => {
    for (const [code, areas] of Object.entries(PAINT_AREAS)) {
      const source = drawing(code);
      areas.forEach((_, index) => {
        const cut = stencil(source, (hex) => areaOf(hex, areas) === index);
        expect([...inks(cut)].every((ink) => ink === "#fff" || ink === "#000" || ink === "#000000"), code).toBe(true);
        expect(cut, code).toContain("#fff");
        expect(cut.match(/<svg\b/g), code).toHaveLength(1);
      });
    }
  });

  it("keeps SVG's silent black and the inherited paint of the root", () => {
    const flag = '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"><path d="M0 0h3v1H0z"/><path fill="#c00" d="M0 1h3v1H0z"/></svg>';
    expect(stencil(flag, (hex) => hex === "#000000")).toContain('<g fill="#fff"><path d="M0 0h3v1H0z"/><path fill="#000"');
    expect(stencil(flag, (hex) => hex === "#cc0000")).toContain('<g fill="#000"><path d="M0 0h3v1H0z"/><path fill="#fff"');
    expect(stencil(flag, () => true)).toContain('viewBox="0 0 3 2"');
  });
});

describe("paint box", () => {
  it("holds every colour of the flag, clear decoys and a name of its own for each paint", () => {
    for (const difficulty of LEVELS) for (const country of paintPool(difficulty)) {
      const own = PAINT_AREAS[country.flag].map((area) => area.hex);
      for (let run = 0; run < 6; run++) {
        const box = paintBox(own, difficulty, Math.random), label = `${difficulty} ${country.name.en} ${box.join(" ")}`;
        for (const hex of own) expect(box, label).toContain(hex);
        expect([4, 6, 8], label).toContain(box.length);
        expect(box.length, label).toBeGreaterThanOrEqual(own.length + 2);
        for (const locale of ["de", "en"] as const) expect(new Set(paintNames(box, locale)).size, `${label} ${paintNames(box, locale).join(" ")}`).toBe(box.length);
        for (const hex of box) if (!own.includes(hex)) for (const mine of own) expect(colorDistance(hex, mine), label).toBeGreaterThan(0.165);
      }
    }
  });

  it("tempts with other shades only above the easy level", () => {
    const own = PAINT_AREAS.fr.map((area) => area.hex), families = own.map(paintFamily);
    const twins = (difficulty: Difficulty) => Math.max(...Array.from({ length: 30 }, () => paintBox(own, difficulty, Math.random).filter((hex) => !own.includes(hex) && families.includes(paintFamily(hex))).length));
    expect(twins("easy")).toBe(0);
    expect(twins("medium")).toBe(1);
    expect(twins("hard")).toBe(2);
  });

  it("names shades the way people do", () => {
    expect(paintNames(["#8a1538", "#ffffff"], "de")).toEqual(["Dunkelrot", "Weiß"]);
    expect(paintNames(["#62b5e5", "#012169", "#c8102e"], "de")).toEqual(["Hellblau", "Dunkelblau", "Rot"]);
    expect(paintNames(["#ffce00", "#f77f00", "#000000"], "en")).toEqual(["Yellow", "Orange", "Black"]);
    expect(paintNames(["#0038a8", "#6ab2e7"], "en")).toEqual(["Blue", "Light blue"]);
  });

  it("rates mixed colours by how alike they look", () => {
    expect(closeness("#dd0000", "#dd0000")).toBe(1);
    expect(closeness("#000000", "#ffffff")).toBe(0);
    expect(closeness("#ffce00", "#fcd116")).toBeGreaterThan(0.95);
    expect(closeness("#d52b1e", "#ff0000")).toBeGreaterThan(0.8);
    expect(closeness("#888888", "#d52b1e")).toBeLessThan(0.6);
    expect(closeness("#0038a8", "#6ab2e7")).toBeLessThan(0.4);
  });
});

describe("dealing", () => {
  it("is repeatable from the seed, brings no flag twice and has enough of them at every level", () => {
    for (const difficulty of LEVELS) {
      expect(paintPool(difficulty).length, difficulty).toBeGreaterThanOrEqual(40);
      const first = paintRounds({ difficulty, count: 25, seed: "gb" }), again = paintRounds({ difficulty, count: 25, seed: "gb" });
      expect(again).toEqual(first);
      expect(new Set(first.map((round) => round.country.cca3)).size).toBe(25);
    }
  });

  it("prefers flags the player has not painted lately", () => {
    const pool = paintPool("medium"), seen = pool.slice(0, pool.length - 12).map((country) => country.cca3);
    const dealt = paintRounds({ difficulty: "medium", count: 10, seed: "gb", recent: { seen, missed: [] } });
    expect(dealt.every((round) => !seen.includes(round.country.cca3))).toBe(true);
  });
});
