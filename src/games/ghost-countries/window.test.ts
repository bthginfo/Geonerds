import { describe, expect, it } from "vitest";
import { aimAt } from "./aim";
import { Atlas } from "./atlas";
import { contains } from "./boxes";
import { hold, MAX_ZOOM, toScreen, zoomAt, type Size } from "./camera";
import { pathsThrough, type Arrow } from "./compass";
import { GHOSTS, type Ghost } from "./ghosts";
import { Haunt } from "./haunt";
import { BUTTONS, frameOf, layoutFor, startView } from "./layout";
import { readingOrder } from "./plane";
import type { Scene } from "./scene";
import { WORLD } from "./test-world";
import { windowFor } from "./window";

const BAR = 61, PHONES: Size[] = [{ width: 360, height: 640 }, { width: 844, height: 390 }];
/** Few neighbours, whatever part of the sea the window shows. */
const LONELY = ["new-holland", "newfoundland", "korea"];
const rounds: { ghost: Ghost; scene: Scene }[] = GHOSTS.map((ghost) => ({ ghost, scene: new Atlas(WORLD, ghost.level, "en", "test").scene(ghost) }));
/** Where the light and the keyboard begin. */
const inMiddle = ({ plane }: Scene) => readingOrder(plane).reduce((best, land) => (Math.hypot(...land.at) < Math.hypot(...best.at) ? land : best));

function opening({ scene, ghost }: (typeof rounds)[number], size: Size) {
  const homes = scene.homes.map((code) => scene.plane.byCode.get(code)!), layout = layoutFor(size, BAR, ghost.level === "easy");
  return { homes, layout, view: startView(scene.plane.region, homes, layout, size) };
}

describe("the window of a round", () => {
  it("shows every country in play and the place of the story", () => {
    for (const { ghost, scene: { plane, spot } } of rounds) {
      const { wide, tall } = plane.region;
      for (const code of [...ghost.today, ...(ghost.also ?? [])]) {
        const land = plane.byCode.get(code), where = `${ghost.id} ${code}`;
        expect(land, where).toBeDefined();
        expect(land!.room, where).toBeGreaterThan(0);
        expect(Math.abs(land!.at[0]), where).toBeLessThan(wide * 0.47);
        expect(Math.abs(land!.at[1]), where).toBeLessThan(tall * 0.47);
      }
      if (spot) expect(Math.max(Math.abs(spot.at[0]) / wide, Math.abs(spot.at[1]) / tall), `${ghost.id} spot`).toBeLessThan(0.48);
    }
  });

  it("leaves something to think about", () => {
    for (const { ghost, scene } of rounds) {
      const others = readingOrder(scene.plane).filter((land) => !ghost.today.includes(land.code!));
      expect(others.length, ghost.id).toBeGreaterThanOrEqual(LONELY.includes(ghost.id) ? 4 : 5);
    }
  });

  it("keeps a country in play whole and out of the sky, if it is not too large", () => {
    for (const round of rounds) for (const size of PHONES) {
      const { homes: [{ main }, ...more], layout: { map, place }, view } = opening(round, size), [x0, y0] = toScreen(view, size, main[0]), [x1, y1] = toScreen(view, size, main[1]), where = `${round.ghost.id} ${size.width}`;
      if (more.length || x1 - x0 > map.w * 0.8 || y1 - y0 > map.h * 0.8) continue;
      expect(x0, where).toBeGreaterThanOrEqual(map.x);
      expect(y0, where).toBeGreaterThanOrEqual(map.y + (place === "above" ? 24 : 0));
      expect(x1, where).toBeLessThanOrEqual(map.x + map.w);
      expect(y1, where).toBeLessThanOrEqual(map.y + map.h);
    }
  });

  it("does not give the answer away by putting it in the middle", () => {
    const plain = rounds.filter(({ ghost }) => ghost.today.length === 1);
    const given = plain.filter(({ ghost, scene }) => inMiddle(scene).code === ghost.today[0]);
    expect(given.length).toBeGreaterThan(0);
    expect(given.length / plain.length).toBeLessThan(0.2);
  });

  it("is the same for both players of a duel and another one next time", () => {
    const some = rounds.filter((_, i) => i % 4 === 0), moved = some.filter(({ ghost, scene }) => {
      expect(windowFor(WORLD, ghost, "test")).toEqual(scene.plane.region);
      return windowFor(WORLD, ghost, "other").at.join() !== scene.plane.region.at.join();
    });
    expect(moved.length).toBeGreaterThan(some.length * 0.9);
  });
});

describe("a finger on a phone", () => {
  it("finds every country in play, at most after one zoom", () => {
    for (const round of rounds) for (const size of PHONES) {
      const { homes, layout, view: base } = opening(round, size), { plane } = round.scene;
      for (const land of homes) {
        const where = `${round.ghost.id} ${land.code} ${size.width}`;
        let view = base, at = toScreen(view, size, land.at), aim = aimAt(plane, view, size, at, { touch: true, canZoom: true });
        expect(contains(layout.map, at), where).toBe(true);
        for (let i = 0; i < 2 && aim.kind === "zoom"; i++) {
          view = hold(zoomAt(view, aim.factor, at, size, base), frameOf(plane.region), layout.map, size, base);
          at = toScreen(view, size, land.at);
          aim = aimAt(plane, view, size, at, { touch: true, canZoom: view.k < base.k * MAX_ZOOM * 0.8 });
        }
        expect(aim, where).toEqual({ kind: "pick", ccn3: land.code });
      }
    }
  });

  it("is not kept away from a small country by the zoom buttons", () => {
    for (const round of rounds) for (const size of PHONES) {
      if (round.ghost.today.length > 1) continue;
      const { homes: [land], layout: { map }, view } = opening(round, size), [x, y] = toScreen(view, size, land.at);
      expect(x > map.x + map.w - BUTTONS.w && y > map.y + map.h - BUTTONS.h, `${round.ghost.id} ${size.width}`).toBe(false);
    }
  });

  it("sees the whole ghost: on easy it floats clear of the buttons and the edge", () => {
    for (const round of rounds) for (const size of PHONES) {
      if (round.ghost.level !== "easy") continue;
      const { homes, layout, view } = opening(round, size), { map } = layout, haunt = new Haunt(round.scene, homes);
      haunt.settle(layout, view, size);
      let covered = 0;
      for (let x = 6; x < BUTTONS.w; x += 8) for (let y = 6; y < BUTTONS.h; y += 8) if (haunt.covers([map.x + map.w - x, map.y + map.h - y], view, size)) covered++;
      expect(covered, `${round.ghost.id} ${size.width}`).toBeLessThan(16);
      for (let y = 4; y < size.height; y += 6) for (const x of [1, map.x + map.w - 1]) expect(haunt.covers([x, y], view, size), `${round.ghost.id} ${size.width} edge`).toBe(false);
      expect(contains(map, haunt.place(view, size)), round.ghost.id).toBe(true);
    }
  });
});

describe("arrow keys", () => {
  it("bring somebody who looks at the map to every country in play, in few steps", () => {
    let steps = 0, walks = 0;
    for (const { ghost, scene } of rounds) {
      const paths = pathsThrough(readingOrder(scene.plane)), start = inMiddle(scene);
      for (const code of ghost.today) {
        const goal = scene.plane.byCode.get(code)!, seen = new Set([start]);
        let here = start;
        // The arrow that points best towards the country, or the second best when that leads back.
        while (here !== goal) {
          const dx = goal.at[0] - here.at[0], dy = goal.at[1] - here.at[1], along: Arrow = dx > 0 ? "ArrowRight" : "ArrowLeft", down: Arrow = dy > 0 ? "ArrowDown" : "ArrowUp";
          const next = (Math.abs(dx) > Math.abs(dy) ? [along, down] : [down, along]).map((key) => paths.get(here)![key]).find((land) => land && !seen.has(land));
          expect(next, `${ghost.id}: ${here.code} to ${code}`).toBeTruthy();
          here = next!;
          seen.add(here);
        }
        steps += seen.size - 1; walks++;
      }
    }
    expect(steps / walks).toBeLessThan(2.5);
  });
});
