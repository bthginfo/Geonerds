import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { parseCountries } from "@/lib/geo";
import type { Locale } from "@/lib/types";
import { flaws, printsOf } from "./check";
import { circlesOf } from "./circle";
import { FLAG_SIGNS, RUNS, SHAPES } from "./facts";
import { fontOf, groundOf, paperOf, type Ground, type Size } from "./ground";
import { CITIES, LINES, SEAS, TITLES } from "./names";
import { PAGES, type AtlasPage, type Code, type Spot } from "./pages";
import { PLACES } from "./places";
import { areaDistance, grow, inside, within } from "./plane";
import { readPrank, wholeOf, type Layer } from "./pranks";
import { makeRun } from "./run";
import { sceneOf } from "./tidy";

const world = parseCountries(JSON.parse(readFileSync("public/geo/countries-50m.json", "utf8")));
const capitals = new Map((JSON.parse(readFileSync("public/geo/capitals.json", "utf8")) as { code: string; lat: number; lng: number }[]).map(({ code, lat, lng }): [Code, Spot] => [code, [lng, lat]]));
const LOCALES: Locale[] = ["de", "en"], SMALL: Size = { width: 320, height: 279 };
/** Map windows as measured on phones, upright and sideways, on a tablet and on desktops. */
const SIZES: Size[] = [SMALL, { width: 350, height: 303 }, { width: 350, height: 479 }, { width: 390, height: 538 }, { width: 485, height: 273 }, { width: 724, height: 657 }, { width: 774, height: 475 }, { width: 866, height: 769 }];
const NONE = new Set<number>(), textsOf = (page: AtlasPage) => [...page.easy, ...page.medium, ...page.hard];
const pages = Object.values(PAGES), prankOf = (page: AtlasPage, text: string) => readPrank(text, PLACES[page.id].spots);
/** Drawing a map is what takes time, so the tests share them. */
const drawn = new Map<string, Ground>();
function groundFor(page: AtlasPage, size: Size, whole: readonly Code[] = []): Ground {
  const key = `${page.id} ${size.width}x${size.height} ${whole.join()}`, ground = drawn.get(key) ?? groundOf(page, size, world, whole);
  drawn.set(key, ground);
  return ground;
}

describe("pages of the atlas", () => {
  it("are cleanly drawn in both languages on every screen", { timeout: 60_000 }, () => {
    const found: string[] = [];
    for (const page of pages) for (const size of SIZES) {
      const ground = groundFor(page, size), font = fontOf(page, size);
      expect(font).toBeGreaterThanOrEqual(12);
      for (const locale of LOCALES) for (const layer of ["capitals", "flags"] as Layer[]) found.push(...flaws(sceneOf({ ground, font, locale, layer, pranks: [], capitals }), NONE).map((flaw) => `${page.id} ${size.width}x${size.height} ${locale} ${layer}: ${flaw}`));
    }
    expect(found).toEqual([]);
  });

  it("stay clean with every prank and after it", { timeout: 60_000 }, () => {
    const found: string[] = [];
    for (const page of pages) {
      const font = fontOf(page, SMALL);
      textsOf(page).forEach((text, i) => {
        // Languages and layers take turns; the runs below bring the other combinations and sizes.
        const pranks = [prankOf(page, text)], ground = groundFor(page, SMALL, wholeOf(pranks)), [{ kind }] = pranks;
        const locale = LOCALES[i % 2], layer: Layer = kind === "capital" || (kind !== "flags" && i % 4 < 2) ? "capitals" : "flags", scene = sceneOf({ ground, font, locale, layer, pranks, capitals });
        for (const solved of [NONE, new Set([0])]) found.push(...flaws(scene, solved).map((flaw) => `${page.id} ${text} ${locale} ${layer} ${solved.size ? "after" : "before"}: ${flaw}`));
      });
    }
    expect(found).toEqual([]);
  });

  it("know everything they print", () => {
    for (const page of pages) {
      const places = PLACES[page.id];
      for (const code of page.names) { expect(places.names[code], `${page.id} ${code}`).toBeDefined(); expect(places.seats[code], `${page.id} ${code}`).toBeDefined(); }
      for (const code of [...page.capitals, ...page.flags]) expect(getCountryByCca3(code), code).toBeDefined();
      for (const code of page.capitals) { expect(capitals.has(code)).toBe(true); expect(places.capitals[code]).toBeDefined(); expect(page.names).toContain(code); }
      for (const code of page.flags) { expect(places.flags[code]).toBeDefined(); expect(FLAG_SIGNS[code], code).toBeDefined(); expect(page.names).toContain(code); }
      for (const id of page.seas) { expect(SEAS[id], id).toBeDefined(); expect(places.seas[id]).toBeDefined(); }
      expect(TITLES[page.id]).toBeDefined();
      expect(new Set(textsOf(page)).size, page.id).toBe(textsOf(page).length);
      for (const text of textsOf(page)) {
        const prank = prankOf(page, text), named = (...codes: Code[]) => codes.forEach((code) => expect(page.names, `${page.id} ${text}`).toContain(code));
        if (prank.kind === "names") named(prank.a, prank.b);
        if (prank.kind === "flipped") { named(prank.code); expect(SHAPES[text], text).toBeDefined(); }
        if (prank.kind === "twin" || prank.kind === "moved") named(prank.code);
        if (prank.kind === "flags") for (const code of [prank.a, prank.b]) expect(page.flags, `${page.id} ${text}`).toContain(code);
        if (prank.kind === "seas") for (const id of [prank.a, prank.b]) expect(page.seas, `${page.id} ${text}`).toContain(id);
        if (prank.kind === "capital") for (const code of prank.how === "swapped" ? [prank.a, prank.b] : [prank.code]) expect(page.capitals, `${page.id} ${text}`).toContain(code);
        if (prank.kind === "capital" && prank.how === "strayed") expect(page.names, `${page.id} ${text}`).toContain(prank.into);
        if (prank.kind === "line") { expect(page.lines, `${page.id} ${text}`).toContain(prank.id); if (prank.how !== "renamed") expect(RUNS[`${page.id}/${prank.id}`] ?? RUNS[`${page.id}/${prank.how === "swapped" ? prank.as : ""}`], text).toBeDefined(); }
        if (prank.kind === "title") { expect(TITLES[prank.as], text).toBeDefined(); expect(prank.as).not.toBe(page.id); }
      }
    }
  });

  it("show what a prank is about, large enough to be seen", { timeout: 60_000 }, () => {
    for (const page of pages) for (const size of [SMALL, SIZES[4]]) for (const text of textsOf(page)) {
      const prank = prankOf(page, text);
      if (!("code" in prank) || prank.kind === "capital") continue;
      const ground = groundFor(page, size), land = ground.lands.find((one) => one.code === prank.code), label = `${page.id} ${text} ${size.width}`;
      expect(land, label).toBeDefined();
      if (!land) continue;
      const [x, y] = prank.kind === "moved" ? ground.project(prank.to) : land.centre, across = Math.sqrt(land.area) * (prank.kind === "size" ? Math.max(1, Math.sqrt(prank.times)) : 1);
      expect(x > 8 && y > 8 && x < size.width - 8 && y < size.height - 8, label).toBe(true);
      // Jamaica, the smallest of them, is about 18 by 8 pixels on the smallest phone and always carries its name.
      expect(across, label).toBeGreaterThan(prank.kind === "missing" || prank.kind === "moved" ? 9.5 : 12.5);
    }
  });

  it("circle what was wrong, both halves of a swap, without leaving the paper", { timeout: 60_000 }, () => {
    for (const page of pages) for (const text of textsOf(page)) {
      const prank = prankOf(page, text), size = SIZES[1], locale = LOCALES[text.length % 2], label = `${page.id} ${text} ${locale}`;
      if (prank.kind === "title") continue;
      const scene = sceneOf({ ground: groundFor(page, size, wholeOf([prank])), font: fontOf(page, size), locale, layer: prank.kind === "flags" ? "flags" : "capitals", pranks: [prank], capitals }), circles = circlesOf(scene, 0);
      for (const circle of circles) expect(within(circle, grow([0, 0, size.width, size.height], paperOf(size).rim)), label).toBe(true);
      const swap = "b" in prank, own = (solved: ReadonlySet<number>) => printsOf(scene, solved).filter(({ id, by }) => by === 0 && (swap || !/^(capital|star)/.test(id)));
      // A swap is circled as it was and as it is; what has gone is circled where it was, everything else where it belongs.
      const inside = [...own(new Set([0])), ...(swap || prank.kind === "twin" || prank.kind === "island" ? own(NONE) : [])];
      if (swap) expect(inside.length, label).toBeGreaterThanOrEqual(4);
      for (const { id, box } of inside) expect(circles.some((circle) => within(box, circle)), `${label} ${id}`).toBe(true);
    }
  });

  it("put stars and cities into the right country", () => {
    for (const page of pages) {
      const ground = groundOf(page, { width: 960, height: 740 }, world);
      const landUnder = (spot: Spot) => ground.lands.find((land) => inside(land.rings, ground.project(spot)))?.code;
      for (const text of textsOf(page)) {
        const prank = prankOf(page, text);
        if (prank.kind !== "capital" || prank.how === "swapped") continue;
        if (prank.how === "strayed") { expect(landUnder(prank.to), `${page.id} ${text}`).toBe(prank.into); continue; }
        const city = CITIES[prank.city], own = ground.lands.find((land) => land.code === city.code);
        expect(own && areaDistance(own.rings, ground.project(city.at)), `${page.id} ${text}`).toBeLessThan(4);
        const seat = capitals.get(city.code);
        expect(seat && Math.hypot(seat[0] - city.at[0], seat[1] - city.at[1])).toBeGreaterThan(0.9);
      }
      for (const id of page.seas) expect(landUnder(PLACES[page.id].seas[id]), `${page.id} ${id}`).toBeUndefined();
    }
    for (const { lat } of Object.values(LINES)) expect([0, 23.44, 66.56]).toContain(Math.abs(lat));
  });

  it("have exactly the planned mistakes in every run", { timeout: 60_000 }, () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (let i = 0; i < SIZES.length; i++) for (const round of makeRun(`exact-${i}`, difficulty)) {
      const size = SIZES[i % SIZES.length], ground = groundFor(round.page, size, wholeOf(round.pranks)), font = fontOf(round.page, size), locale = LOCALES[i % 2];
      const scene = sceneOf({ ground, font, locale, layer: round.layer, pranks: round.pranks, capitals }), clean = sceneOf({ ground, font, locale, layer: round.layer, pranks: [], capitals });
      const marks = [...scene.actors, ...scene.names, ...scene.capitals, ...scene.flags, ...scene.seas, ...scene.lines, scene.compass, scene.title, ...scene.islands];
      // Whatever differs from the true page belongs to a prank, and every prank changes something.
      const changed = marks.flatMap((mark) => Object.values(mark).some((value) => value && typeof value === "object" && "wrong" in value && JSON.stringify(value.wrong) !== JSON.stringify(value.right)) ? [mark.by] : []);
      expect([...new Set(changed)].sort(), round.key).toEqual(round.pranks.map((_, by) => by));
      const right = { names: scene.names.filter((mark) => mark.shown.right).map((mark) => [mark.code, mark.at.right, mark.lines.right]), capitals: scene.capitals.map((mark) => [mark.code, mark.star.right, mark.at.right, mark.lines.right]), flags: scene.flags.map((mark) => [mark.code, mark.at.right]), lines: scene.lines.map((mark) => [mark.path.right, mark.lines.right]), title: scene.title.text.right, compass: scene.compass.letters.right };
      expect(right, round.key).toEqual({ names: clean.names.map((mark) => [mark.code, mark.at.right, mark.lines.right]), capitals: clean.capitals.map((mark) => [mark.code, mark.star.right, mark.at.right, mark.lines.right]), flags: clean.flags.map((mark) => [mark.code, mark.at.right]), lines: clean.lines.map((mark) => [mark.path.right, mark.lines.right]), title: clean.title.text.right, compass: clean.compass.letters.right });
      expect(flaws(scene, NONE), `${round.key} ${size.width}x${size.height} ${locale} ${round.layer}`).toEqual([]);
    }
  });
});
