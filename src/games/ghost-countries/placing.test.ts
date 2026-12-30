import { describe, expect, it } from "vitest";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { seededShuffle } from "@/lib/random";
import { Atlas } from "./atlas";
import { around, contains, grown } from "./boxes";
import { toScreen, type Rect, type Size } from "./camera";
import { CHIP_HEIGHT } from "./chips";
import { GHOSTS } from "./ghosts";
import { answerView, buttonsOf, clearOf, creditOf, layoutFor, startView } from "./layout";
import { between, groundOf, meet, middleOf, placeNames, type Tag } from "./placing";
import { KOSOVO } from "./plane";
import { WORLD } from "./test-world";

const SMALL: Size = { width: 360, height: 640 }, PHONE: Size = { width: 390, height: 844 }, FLAT: Size = { width: 844, height: 390 }, DESKTOP: Size = { width: 1280, height: 720 };
const BAR = 61, DOCK = 210;
const many = GHOSTS.filter((ghost) => ghost.today.length > 1).map((ghost) => ({ ghost, scene: new Atlas(WORLD, ghost.level, "de", "test").scene(ghost) }));

/** The names of a ghost that has just come home, in the order in which somebody may have found its countries. */
function atHome({ ghost, scene }: (typeof many)[number], size: Size, seed: string) {
  const homes = scene.homes.map((code) => scene.plane.byCode.get(code)!), layout = layoutFor(size, BAR, ghost.level === "easy"), whole = around(homes, 1, true);
  const view = answerView(startView(scene.plane.region, homes, layout, size), scene.spot ? grown(whole, scene.spot.at) : whole, layout, DOCK, size), bounds = clearOf(layout, DOCK), avoid = [buttonsOf(layout), creditOf(layout)];
  const tags = seededShuffle(homes, seed).map((land): Tag & { code: string } => {
    const [x, y] = toScreen(view, size, land.at), name = land.code === KOSOVO ? "Kosovo" : countryName(getCountryByCca3(land.code!)!, "de");
    return { code: land.code!, place: { x: x - 5, y: y - 5, w: 10, h: 10 }, w: 38 + Math.round(name.length * 7.4), h: CHIP_HEIGHT, ground: groundOf(land, view, size) };
  });
  return { tags, bounds, avoid, places: placeNames(tags, bounds, avoid) };
}
const cases = (sizes: Size[], check: (end: ReturnType<typeof atHome>, where: string, id: string) => void) => {
  for (const one of many) for (const size of sizes) for (const seed of ["a", "b"]) check(atHome(one, size, seed), `${one.ghost.id} ${size.width} ${seed}`, one.ghost.id);
};

describe("names on the map", () => {
  it("never cover each other, the buttons, the credit line or the edge", () => {
    cases([SMALL, FLAT, DESKTOP], ({ places, bounds, avoid }, where) => {
      const rects = places.flatMap((placed) => (placed ? [placed.rect] : []));
      rects.forEach((rect, i) => {
        expect([...avoid, ...rects.slice(i + 1)].some((other) => meet(rect, other)), where).toBe(false);
        for (const corner of [[rect.x, rect.y], [rect.x + rect.w, rect.y + rect.h]] as const) expect(contains(bounds, [...corner]), where).toBe(true);
      });
    });
  });

  it("cannot be taken for the name of another country", () => {
    cases([SMALL, PHONE, FLAT, DESKTOP], ({ tags, places }, where) => {
      places.forEach((placed, i) => {
        if (!placed) return;
        const { rect, line } = placed, { place, ground, code } = tags[i], far = between(rect, place), others = tags.filter((_, j) => j !== i);
        const clear = line || ground?.(middleOf(rect)) || (far < 16 && others.every((other) => between(rect, other.place) >= far));
        expect(clear, `${where} ${code}`).toBeTruthy();
        // No dot of another country vanishes under it, and its line touches no other name.
        expect(others.some((other) => between(rect, other.place) === 0), `${where} ${code} covers`).toBe(false);
        if (line) for (const [j, other] of places.entries()) if (other && j !== i) for (let t = 0; t <= 1; t += 0.1) expect(contains(other.rect, [line[0][0] + (line[1][0] - line[0][0]) * t, line[0][1] + (line[1][1] - line[0][1]) * t]), `${where} ${code} line`).toBe(false);
      });
    });
  });

  it("are all there where there is room, and most of them on the smallest phone", () => {
    cases([SMALL, PHONE, DESKTOP], ({ places }, where) => {
      const shown = places.filter(Boolean).length;
      expect(places[0], where).toBeTruthy();
      expect(shown, where).toBeGreaterThanOrEqual(places.length < 10 ? places.length : where.includes("1280") ? 14 : 8);
    });
  });

  it("stay where they are when nothing has changed", () => {
    const { tags, places, bounds, avoid } = atHome(many.find(({ ghost }) => ghost.id === "yugoslavia")!, PHONE, "a");
    const again = placeNames(tags.map((tag, i) => { const at = places[i] && middleOf(places[i].rect), from = middleOf(tag.place); return { ...tag, was: at && [at[0] - from[0], at[1] - from[1]] }; }), bounds, avoid);
    const round = (rect: Rect | undefined) => rect && [Math.round(rect.x), Math.round(rect.y)];
    expect(again.map((placed) => round(placed?.rect))).toEqual(places.map((placed) => round(placed?.rect)));
  });

  it("show the latest one even without any room", () => {
    const place = { x: 40, y: 20, w: 10, h: 10 }, tag: Tag = { place, w: 90, h: CHIP_HEIGHT };
    expect(placeNames([tag, tag], { x: 0, y: 0, w: 100, h: 50 }, [{ x: 0, y: 0, w: 100, h: 50 }]).map(Boolean)).toEqual([true, false]);
  });
});
