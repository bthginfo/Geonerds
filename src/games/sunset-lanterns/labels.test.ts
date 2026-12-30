import { describe, expect, it } from "vitest";
import { createSeededRandom } from "@/lib/random";
import { frameGroup, seenFrom, type Standing } from "./framing";
import { lanternBox, placeNames, type Box, type Stand } from "./labels";
import { toVec3 } from "@/components/globe/math";

const cover = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const boxOf = (stand: Stand, at: { x: number; y: number }): Box => ({ left: stand.x + at.x - stand.width / 2, right: stand.x + at.x + stand.width / 2, top: stand.y + at.y - stand.height / 2, bottom: stand.y + at.y + stand.height / 2 });

describe("names of the lanterns", () => {
  const frame: Box = { left: 0, top: 110, right: 390, bottom: 620 };
  it("stand below their lantern when there is room", () => {
    const stand: Stand = { x: 200, y: 300, half: 18, tall: 64, foot: 7, width: 90, height: 26 };
    const [at] = placeNames([stand], frame);
    expect(at.x).toBe(0);
    expect(at.y).toBeGreaterThan(stand.foot + stand.height / 2);
  });
  it("never leave the picture and hardly ever cover each other", () => {
    const random = createSeededRandom("names");
    let covered = 0;
    for (let round = 0; round < 60; round++) {
      const stands = Array.from({ length: 4 }, (): Stand => ({ x: 20 + random() * 350, y: 190 + random() * 410, half: 18, tall: 64, foot: 7, width: 60 + random() * 90, height: random() > 0.5 ? 26 : 41 }));
      const names = placeNames(stands, frame).map((at, i) => boxOf(stands[i], at));
      for (const box of names) {
        expect(box.left).toBeGreaterThanOrEqual(frame.left - 0.01);
        expect(box.right).toBeLessThanOrEqual(frame.right + 0.01);
        expect(box.top).toBeGreaterThanOrEqual(frame.top - 0.01);
        expect(box.bottom).toBeLessThanOrEqual(frame.bottom + 0.01);
      }
      names.forEach((a, i) => names.slice(i + 1).forEach((b) => { covered += cover(a, b); }));
    }
    expect(covered / 60).toBeLessThan(60);
  });
  it("leave a lantern alone when they can", () => {
    const stands: Stand[] = [{ x: 120, y: 300, half: 18, tall: 64, foot: 7, width: 80, height: 26 }, { x: 128, y: 380, half: 18, tall: 64, foot: 7, width: 80, height: 26 }];
    const names = placeNames(stands, frame).map((at, i) => boxOf(stands[i], at));
    for (const name of names) for (const stand of stands) expect(cover(name, lanternBox(stand))).toBe(0);
  });
});

describe("the close look at a question", () => {
  const picture = { width: 360, height: 380, focal: 1100 };
  const lantern = (lat: number, lng: number): Standing => ({ at: toVec3(lat, lng), up: 70, down: 48, half: 56 });
  it("shows every lantern as a whole and comes close when they stand close together", () => {
    const distances = [
      [lantern(30, 31), lantern(33.9, 35.5), lantern(24.7, 46.7), lantern(41, 29)],
      [lantern(51.5, 0), lantern(14.7, -17.4), lantern(-23, -43)],
      [lantern(-33, 151), lantern(35.7, 139.7), lantern(1.3, 103.8), lantern(14.6, 121)],
    ].map((things) => {
      const { view, distance } = frameGroup(things, picture, 2, 8);
      for (const thing of things) {
        const { x, y } = seenFrom(view, distance, picture.focal, thing.at);
        expect(Math.abs(x) + thing.half).toBeLessThan(picture.width / 2 + 4);
        expect(y + thing.up).toBeLessThan(picture.height / 2 + 4);
        expect(thing.down - y).toBeLessThan(picture.height / 2 + 4);
      }
      return distance;
    });
    expect(distances[0]).toBeLessThan(distances[1]);
    expect(distances[0]).toBeGreaterThanOrEqual(2);
  });
  it("stops at the nearest distance for a single place", () => {
    const { view, distance } = frameGroup([lantern(21.4, 39.8)], picture, 2, 8);
    expect(distance).toBe(2);
    expect(view.lng).toBeCloseTo(39.8, 1);
  });
});
