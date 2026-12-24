import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCountryByCca3 } from "@/data/countries";
import { DIFFICULTIES_FOR_TEST } from "@/games/season-test-kit";
import { SleighSim, WISHES } from "./sim";
import { buildWorld, countryAt, gapTo } from "./world";

const world = buildWorld(JSON.parse(readFileSync("public/geo/countries-110m.json", "utf8")));

/** Flies to the middle of each wish and drops there, like a player who knows the map. */
function fly(sim: SleighSim, act: (sim: SleighSim) => void) {
  for (let i = 0; i < 60 * 400 && !sim.over; i++) { act(sim); sim.step(1 / 60); }
  return sim;
}
const good = (sim: SleighSim) => {
  sim.aim = world.boxes.get(sim.wish.cca3)!.lat;
  if (gapTo(world, sim.wish.cca3, sim) === 0) sim.drop();
};

describe("sleigh world", () => {
  it.each([
    [{ lat: 48, lng: 2.5 }, "FRA"], [{ lat: -10, lng: -52 }, "BRA"], [{ lat: 66, lng: -173 }, "RUS"], [{ lat: -29.5, lng: 28.3 }, "LSO"], [{ lat: 0, lng: -140 }, null], [{ lat: 65, lng: -150 }, "USA"],
  ])("finds the country at %j", (point, cca3) => {
    expect(countryAt(world, point)).toBe(cca3);
  });
  it("measures the gap to a border", () => {
    expect(gapTo(world, "FRA", { lat: 47, lng: 2 })).toBe(0);
    expect(gapTo(world, "PRT", { lat: 39, lng: -12 })).toBeGreaterThan(1.5);
    expect(gapTo(world, "PRT", { lat: 39, lng: -12 })).toBeLessThan(3);
  });
});

describe("sleigh flight", () => {
  it("can always be won, on every level and with every sack of wishes", () => {
    for (const difficulty of DIFFICULTIES_FOR_TEST) for (let seed = 0; seed < 25; seed++) {
      const sim = fly(new SleighSim(world, difficulty, String(seed)), good);
      expect(sim.over).toBe(true);
      expect(sim.wishes).toHaveLength(WISHES);
      expect(new Set(sim.wishes.map((w) => w.cca3)).size).toBe(WISHES);
      expect(sim.wishes.filter((w) => !w.good).map((w) => w.cca3), `${difficulty} ${seed}`).toEqual([]);
      expect(sim.elapsed).toBeGreaterThan(30);
      expect(sim.elapsed).toBeLessThan(200);
    }
  });
  it("ends without a single drop, and never counts a gift in the wrong place", () => {
    const idle = fly(new SleighSim(world, "medium", "idle"), () => {});
    expect(idle.over).toBe(true);
    expect(idle.wishes.every((w) => w.good === false && w.missed && w.points === 0)).toBe(true);
    const hasty = fly(new SleighSim(world, "hard", "hasty"), (sim) => { if (gapTo(world, sim.wish.cca3, sim) > 5) sim.drop(); });
    expect(hasty.wishes.some((w) => w.good)).toBe(false);
  });
  it("flies only to the wanted countries when practising them", () => {
    // Germany is too small for the easy level, so it can never have been missed there.
    const wanted = new Set(["FRA", "ESP", "TUR", "AUS", "DEU"]);
    const sim = fly(new SleighSim(world, "easy", "again", wanted), good);
    expect(sim.over).toBe(true);
    expect(sim.wishes.map((w) => w.cca3).sort()).toEqual(["AUS", "ESP", "FRA", "TUR"]);
    expect(sim.wishes.every((w) => w.good)).toBe(true);
  });
  it("deals the same wishes for the same seed and only names real countries", () => {
    const list = (seed: string) => fly(new SleighSim(world, "easy", seed), good).wishes.map((w) => w.cca3);
    expect(list("a")).toEqual(list("a"));
    expect(list("a")).not.toEqual(list("b"));
    expect(list("a").every((code) => getCountryByCca3(code))).toBe(true);
  });
});
