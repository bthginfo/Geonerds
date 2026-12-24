import { describe, expect, it } from "vitest";
import { HOME_LAND, nameSpots, SEA } from "./atlas-names";

const COLS = 40, ROWS = 30;
function page(paint: (x: number, y: number) => number) {
  return Array.from({ length: COLS * ROWS }, (_, index) => paint(index % COLS, Math.floor(index / COLS)));
}
const names = (...ids: number[]) => new Map(ids.map((id) => [id, [[14, 3], [10, 2]] as [number, number][]]));

describe("names of the surrounding countries", () => {
  // The country in the middle, one neighbour all around it.
  const enclave = page((x, y) => (x > 14 && x < 26 && y > 10 && y < 20 ? HOME_LAND : 1));

  it("never writes a name over the country being played", () => {
    const spot = nameSpots(enclave, COLS, ROWS, names(1)).get(1)!;
    expect(spot).toBeDefined();
    const [w, h] = [[14, 3], [10, 2]][spot.size];
    for (let y = Math.floor(spot.y - h / 2); y <= Math.ceil(spot.y + h / 2); y++)
      for (let x = Math.floor(spot.x - w / 2); x <= Math.ceil(spot.x + w / 2); x++) expect(enclave[y * COLS + x]).toBe(1);
  });

  it("keeps names on their own land, with at most a little sea", () => {
    const owner = page((x, y) => (x < 12 ? 1 : x < 20 ? SEA : y < 6 ? 3 : 2));
    const spots = nameSpots(owner, COLS, ROWS, names(1, 2, 3));
    for (const [id, spot] of spots) expect(owner[spot.y * COLS + spot.x]).toBe(id);
    expect(spots.has(2)).toBe(true);
    expect(spots.get(3)?.size).toBe(1); // A narrow strip takes the smaller writing.
  });

  it("leaves out what has no room or no name", () => {
    const owner = page((x, y) => (x < 3 && y < 3 ? 1 : x > 20 ? 2 : SEA));
    const spots = nameSpots(owner, COLS, ROWS, names(1));
    expect(spots.size).toBe(0);
  });
});
