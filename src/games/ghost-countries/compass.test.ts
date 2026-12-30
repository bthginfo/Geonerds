import { describe, expect, it } from "vitest";
import { Atlas } from "./atlas";
import { partOf, pathsThrough, reachOf, windTo, WINDS } from "./compass";
import { GHOSTS } from "./ghosts";
import { hintFor } from "./hint";
import { layFlat, readingOrder } from "./plane";
import { REGIONS } from "./regions";
import { WORLD } from "./test-world";
import { startTurn, tapLand } from "./turn";

const turnOf = (id: string) => startTurn(GHOSTS.find((ghost) => ghost.id === id)!, false);
const planeOf = (id: string) => new Atlas(WORLD, "easy", "en", "test").scene(turnOf(id).ghost).plane;

describe("directions", () => {
  it("name the eight winds, with north at the top", () => {
    const goals: [number, number][] = [[0, -5], [5, -5], [5, 0], [5, 5], [0, 5], [-5, 5], [-5, 0], [-5, -5]];
    expect(goals.map((goal) => windTo([0, 0], goal))).toEqual([...WINDS]);
    expect(partOf([20, 10], { wide: 1000, tall: 1000 })).toBeNull();
    expect(partOf([20, -400], { wide: 1000, tall: 1000 })).toBe("n");
  });

  it("lead from a wrong country to the nearest one that is still missing", () => {
    const siam = tapLand(turnOf("siam"), "CHN");
    expect(hintFor(planeOf("siam"), siam, "CHN")?.close).toBe(false);
    expect(hintFor(planeOf("siam"), siam, "CHN")?.wind).toMatch(/^s/);
    expect(hintFor(planeOf("siam"), siam, "LAO")?.close).toBe(true);
    const parts = turnOf("czechoslovakia"), plane = planeOf("czechoslovakia");
    expect(hintFor(plane, parts, "HUN")?.wind).toMatch(/^n/);
    // With Slovakia found, only the way to Czechia is of use.
    expect(hintFor(plane, tapLand(parts, "SVK"), "HUN")?.wind).toBe("nw");
  });
});

describe("arrow keys", () => {
  const maps = Object.values(REGIONS).map((region) => ({ id: region.id, lands: readingOrder(layFlat(WORLD.list, region)) }));

  it("reach every country of every map from everywhere", () => {
    for (const { id, lands } of maps) {
      const paths = pathsThrough(lands);
      for (const start of lands) {
        const met = reachOf(paths, start);
        expect(lands.filter((land) => !met.has(land)).map((land) => land.code), `${id} from ${start.code}`).toEqual([]);
      }
    }
  });

  it("lead where they point", () => {
    let against = 0, all = 0;
    for (const { lands } of maps) for (const [from, { ArrowRight, ArrowUp }] of pathsThrough(lands)) {
      if (ArrowRight) { all++; if (ArrowRight.at[0] <= from.at[0]) against++; }
      if (ArrowUp) { all++; if (ArrowUp.at[1] >= from.at[1]) against++; }
    }
    expect(against / all).toBeLessThan(0.01);
  });
});
